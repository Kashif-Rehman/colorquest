import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { LetterCode, PaintTool, PaletteDef, SceneDef } from '../types';
import { getSwatchForLetter, letterToNumber } from '../data/palettes';
import {
  DiscoveredRegion,
  EXPORT_8K_H,
  EXPORT_8K_W,
  INK_H,
  INK_W,
  SEG_H,
  SEG_W,
  SegmentedScene,
  segmentLineArtScene,
} from '../utils/segmentScene';
import { PAINT_H, PAINT_W, buildCrispPhotoCanvas } from '../utils/hdPhoto';

const PARCHMENT_BG = '#FAF6EE';
const SEG_CACHE_VER = 'v23';
const MAX_CACHE_ENTRIES = 3;

function triggerHaptic(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported vibration API
  }
}

// Cache compiled Path2D objects per SegmentedScene so fills & exports stay instantaneous
const REGION_PATH2D_CACHE = new WeakMap<SegmentedScene, (Path2D | null)[]>();

function getRegionPath2Ds(seg: SegmentedScene): (Path2D | null)[] {
  const cached = REGION_PATH2D_CACHE.get(seg);
  if (cached) return cached;
  const arr = seg.regionPathDs.map((d) => (d ? new Path2D(d) : null));
  REGION_PATH2D_CACHE.set(seg, arr);
  return arr;
}

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 20;

// Small LRU cache so reopening recent maps is instantaneous without bloating memory
const SEGMENT_CACHE = new Map<string, SegmentedScene>();

function cacheSegmentedScene(key: string, seg: SegmentedScene) {
  if (SEGMENT_CACHE.has(key)) SEGMENT_CACHE.delete(key);
  SEGMENT_CACHE.set(key, seg);
  if (SEGMENT_CACHE.size > MAX_CACHE_ENTRIES) {
    const oldest = SEGMENT_CACHE.keys().next().value;
    if (oldest) SEGMENT_CACHE.delete(oldest);
  }
}

export interface IllustratedCanvasHandle {
  exportPng: (title: string, tier?: '4k' | '8k') => void;
  getSnapshotDataUrl: () => string | null;
  getHighResArtworkDataUrl: () => string | null;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  fillScreen: () => void;
  setZoomLevel: (nextZoom: number) => void;
}

interface IllustratedCanvasProps {
  scene: SceneDef;
  palette: PaletteDef;
  completedIds: number[];
  sampleFilled: boolean;
  activeTool: PaintTool;
  activeLetter: LetterCode | null;
  guideOn: boolean;
  showColorGuide: boolean;
  hintActive: boolean;
  zoom: number;
  usePhotoColors?: boolean;
  onZoomChange: (nextZoom: number) => void;
  onCoverZoomChange?: (coverZoom: number) => void;
  onRegionsReady: (regions: DiscoveredRegion[], effectivePalette: PaletteDef) => void;
  onToggleRegion: (region: DiscoveredRegion, mode: 'fill' | 'erase') => void;
  onMismatch: (neededLetter: LetterCode) => void;
  onHintUsed: () => void;
}

interface TapRipple {
  id: number;
  xPct: number;
  yPct: number;
}

function clampZoom(z: number): number {
  const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
  return clamped <= 1.03 ? 1 : Number(clamped.toFixed(2));
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [161, 53, 22];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const IllustratedCanvas = forwardRef<IllustratedCanvasHandle, IllustratedCanvasProps>(
  function IllustratedCanvas(
    {
      scene,
      palette,
      completedIds,
      sampleFilled,
      activeTool,
      activeLetter,
      guideOn,
      showColorGuide,
      hintActive,
      zoom,
      usePhotoColors = true,
      onZoomChange,
      onCoverZoomChange,
      onRegionsReady,
      onToggleRegion,
      onMismatch,
      onHintUsed,
    },
    ref
  ) {
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const stageElRef = useRef<HTMLDivElement | null>(null);
    const paintCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const segRef = useRef<SegmentedScene | null>(null);
    const previewImgRef = useRef<HTMLImageElement | null>(null);
    const hdPhotoCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

    const onRegionsReadyRef = useRef(onRegionsReady);
    onRegionsReadyRef.current = onRegionsReady;
    const onCoverZoomChangeRef = useRef(onCoverZoomChange);
    onCoverZoomChangeRef.current = onCoverZoomChange;

    const zoomRef = useRef(zoom);
    zoomRef.current = zoom;
    const onZoomChangeRef = useRef(onZoomChange);
    onZoomChangeRef.current = onZoomChange;

    const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

    // Normalized scroll anchor (nx, ny in 0..1 on the map stage) locked to (fx, fy) in viewport
    const pendingFocusRef = useRef<{
      nx: number;
      ny: number;
      fx: number;
      fy: number;
    } | null>(null);

    // Track pointer drag vs tap so zoomed-in panning feels natural
    const dragRef = useRef<{
      pointerId: number;
      startX: number;
      startY: number;
      scrollLeft: number;
      scrollTop: number;
      moved: boolean;
    } | null>(null);

    // Track active touch pointers for smooth two-finger pinch-to-zoom
    const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
    const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
    const suppressTapRef = useRef(false);

    const [ready, setReady] = useState(false);
    const [hasPreviewImg, setHasPreviewImg] = useState(false);
    const [regions, setRegions] = useState<DiscoveredRegion[]>([]);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [contourPathD, setContourPathD] = useState<string | null>(null);
    const [detailPathD, setDetailPathD] = useState<string | null>(null);
    const [isPanning, setIsPanning] = useState(false);
    const [ripple, setRipple] = useState<TapRipple | null>(null);

    const completedSet = useMemo(() => new Set(completedIds), [completedIds]);
    const isAllPainted =
      sampleFilled || (regions.length > 0 && completedSet.size >= regions.length);
    const showExactCompletePhoto = Boolean(isAllPainted && usePhotoColors && hasPreviewImg && scene.previewImage);
    const hasVectorInk = Boolean(contourPathD || detailPathD);

    // Observe the full-bleed viewport so Fit fills max space & Zoom covers 100% of screen
    useEffect(() => {
      const scroller = scrollContainerRef.current;
      if (!scroller) return;
      const update = () => {
        const w = scroller.clientWidth;
        const h = scroller.clientHeight;
        if (w <= 0 || h <= 0) return;
        setViewportSize({ w, h });
        const fitScale = Math.min(w / SEG_W, h / SEG_H);
        const fitW = SEG_W * fitScale;
        const fitH = SEG_H * fitScale;
        const cover = Math.max(w / fitW, h / fitH);
        onCoverZoomChangeRef.current?.(Math.min(MAX_ZOOM, Number(cover.toFixed(2))));
      };
      update();
      const ro = new ResizeObserver(update);
      ro.observe(scroller);
      return () => ro.disconnect();
    }, []);

    // Compute sharp square stage pixel size: full-fit at 100%, expanding edge-to-edge on zoom
    const { stageW, stageH, coverZoom } = useMemo(() => {
      const vw = viewportSize.w || 960;
      const vh = viewportSize.h || 540;
      const fitScale = Math.min(vw / SEG_W, vh / SEG_H);
      const fitW = SEG_W * fitScale;
      const fitH = SEG_H * fitScale;
      const cover = Math.min(MAX_ZOOM, Math.max(vw / fitW, vh / fitH));
      return {
        stageW: Math.max(1, Math.round(fitW * zoom)),
        stageH: Math.max(1, Math.round(fitH * zoom)),
        coverZoom: cover,
      };
    }, [viewportSize.w, viewportSize.h, zoom]);

    const stageSizeRef = useRef({ stageW, stageH, coverZoom });
    stageSizeRef.current = { stageW, stageH, coverZoom };

    /**
     * Zoom smoothly while locking the exact normalized point (nx, ny) under focal point (fx, fy)
     * in the scroll viewport — works seamlessly from centered Fit -> full-screen Cover -> 500% zoom.
     */
    const zoomToPoint = useCallback((rawNextZoom: number, fx?: number, fy?: number) => {
      const nextZoom = clampZoom(rawNextZoom);
      const oldZoom = zoomRef.current;
      if (Math.abs(nextZoom - oldZoom) < 0.005) return;

      const scroller = scrollContainerRef.current;
      const stage = stageElRef.current;
      if (scroller && stage) {
        const sRect = scroller.getBoundingClientRect();
        const stRect = stage.getBoundingClientRect();
        const focalX = fx ?? sRect.width / 2;
        const focalY = fy ?? sRect.height / 2;
        const clientX = sRect.left + focalX;
        const clientY = sRect.top + focalY;
        const nx = stRect.width > 0 ? (clientX - stRect.left) / stRect.width : 0.5;
        const ny = stRect.height > 0 ? (clientY - stRect.top) / stRect.height : 0.5;
        pendingFocusRef.current = {
          nx: Math.max(0, Math.min(1, nx)),
          ny: Math.max(0, Math.min(1, ny)),
          fx: focalX,
          fy: focalY,
        };
      }
      onZoomChangeRef.current(nextZoom);
    }, []);

    // Apply anchored scroll synchronously before browser paint to eliminate jitter
    useLayoutEffect(() => {
      const scroller = scrollContainerRef.current;
      if (!scroller) return;
      if (zoom <= 1) {
        pendingFocusRef.current = null;
        scroller.scrollLeft = 0;
        scroller.scrollTop = 0;
        return;
      }
      const focus = pendingFocusRef.current;
      if (focus) {
        pendingFocusRef.current = null;
        const maxLeft = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
        const maxTop = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        scroller.scrollLeft = Math.max(0, Math.min(maxLeft, focus.nx * stageW - focus.fx));
        scroller.scrollTop = Math.max(0, Math.min(maxTop, focus.ny * stageH - focus.fy));
      }
    }, [zoom, stageW, stageH]);

    // Smooth mouse-wheel / trackpad zoom anchored right under the cursor
    useEffect(() => {
      const scroller = scrollContainerRef.current;
      if (!scroller) return;

      const onWheel = (e: WheelEvent) => {
        if (!ready) return;
        e.preventDefault();
        const rect = scroller.getBoundingClientRect();
        const fx = e.clientX - rect.left;
        const fy = e.clientY - rect.top;
        const delta = Math.max(-180, Math.min(180, e.deltaY));
        const factor = Math.exp(-delta * 0.0028);
        zoomToPoint(zoomRef.current * factor, fx, fy);
      };

      scroller.addEventListener('wheel', onWheel, { passive: false });
      return () => scroller.removeEventListener('wheel', onWheel);
    }, [ready, zoomToPoint]);

    // Build or load cached segmentation whenever scene or palette changes
    useEffect(() => {
      let cancelled = false;
      setReady(false);
      setHasPreviewImg(false);
      setRegions([]);
      setLoadError(null);
      setContourPathD(null);
      setDetailPathD(null);
      segRef.current = null;
      previewImgRef.current = null;
      hdPhotoCanvasRef.current = null;

      const usePhotoAsSource = Boolean(usePhotoColors && scene.previewImage);
      const lineSrc = usePhotoAsSource
        ? scene.previewImage!
        : scene.lineArtImage || scene.mapDesignImage || scene.previewImage;
      if (!lineSrc) {
        setLoadError('No coloring artwork available for this stage.');
        return;
      }

      const cacheKey = `${SEG_CACHE_VER}::${scene.id}::${usePhotoColors ? 'photo' : palette.id}`;
      const cached = SEGMENT_CACHE.get(cacheKey);

      const finalize = (seg: SegmentedScene, prevImg: HTMLImageElement | null) => {
        if (cancelled) return;
        segRef.current = seg;
        previewImgRef.current = prevImg;
        hdPhotoCanvasRef.current =
          prevImg && usePhotoColors ? buildCrispPhotoCanvas(prevImg, PAINT_W, PAINT_H) : null;
        setHasPreviewImg(Boolean(prevImg));

        const inkCanvas = inkCanvasRef.current;
        if (inkCanvas) {
          const iCtx = inkCanvas.getContext('2d');
          if (iCtx) {
            iCtx.clearRect(0, 0, INK_W, INK_H);
            // Only upload the 33MB raster 4K ink canvas when live SVG vector ink is unavailable
            if (!seg.contourPathD && !seg.detailPathD) {
              iCtx.putImageData(seg.inkImageData, 0, 0);
            }
          }
        }
        setContourPathD(seg.contourPathD);
        setDetailPathD(seg.detailPathD);
        setRegions(seg.regions);
        onRegionsReadyRef.current(seg.regions, seg.effectivePalette);
        setReady(true);
      };

      const loadPreview = (cb: (prev: HTMLImageElement | null) => void) => {
        if (!scene.previewImage) {
          cb(null);
          return;
        }
        const pImg = new Image();
        if (/^https?:\/\//i.test(scene.previewImage)) {
          pImg.crossOrigin = 'anonymous';
        }
        pImg.onload = () => cb(pImg);
        pImg.onerror = () => cb(null);
        pImg.src = scene.previewImage;
      };

      if (cached) {
        cacheSegmentedScene(cacheKey, cached);
        loadPreview((prev) => finalize(cached, prev));
        return () => {
          cancelled = true;
        };
      }

      const runWithFallbackLineArt = () => {
        const fallbackSrc = scene.lineArtImage || scene.mapDesignImage;
        if (!fallbackSrc || fallbackSrc === lineSrc) {
          if (!cancelled) {
            setLoadError('Could not load the map illustration. Please try again.');
          }
          return;
        }
        const fbImg = new Image();
        if (/^https?:\/\//i.test(fallbackSrc)) {
          fbImg.crossOrigin = 'anonymous';
        }
        fbImg.onload = () => {
          if (cancelled) return;
          try {
            const seg = segmentLineArtScene(scene, palette, fbImg, null, false);
            cacheSegmentedScene(cacheKey, seg);
            finalize(seg, null);
          } catch {
            if (!cancelled) {
              setLoadError('Could not prepare this illustration. Please reload.');
            }
          }
        };
        fbImg.onerror = () => {
          if (!cancelled) {
            setLoadError('Could not load the map illustration. Please try again.');
          }
        };
        fbImg.src = fallbackSrc;
      };

      const lineImg = new Image();
      if (/^https?:\/\//i.test(lineSrc)) {
        lineImg.crossOrigin = 'anonymous';
      }
      lineImg.onload = () => {
        if (cancelled) return;
        const finishSegment = (prev: HTMLImageElement | null) => {
          if (cancelled) return;
          try {
            const seg = segmentLineArtScene(scene, palette, lineImg, prev, usePhotoColors);
            cacheSegmentedScene(cacheKey, seg);
            finalize(seg, prev);
          } catch {
            if (!cancelled) {
              setLoadError('Could not prepare this illustration. Please reload.');
            }
          }
        };

        // When segmenting directly from the color photo, reuse the exact same image instance
        // (zero duplicate download, guaranteed 0.0px alignment between outlines and colors!)
        if (usePhotoAsSource) {
          finishSegment(lineImg);
        } else {
          loadPreview(finishSegment);
        }
      };
      lineImg.onerror = () => {
        if (usePhotoAsSource) {
          runWithFallbackLineArt();
        } else if (!cancelled) {
          setLoadError('Could not load the map illustration. Please try again.');
        }
      };
      lineImg.src = lineSrc;

      return () => {
        cancelled = true;
      };
    }, [scene.id, scene.lineArtImage, scene.mapDesignImage, scene.previewImage, palette.id, usePhotoColors]);

    // Render filled regions into target export/snapshot canvas (exact photo pixels clipped to vector Path2Ds in photo mode!)
    const drawPaintedRegions = useCallback(
      (
        ctx: CanvasRenderingContext2D,
        targetW: number,
        targetH: number,
        seg: SegmentedScene
      ) => {
        const allPainted =
          sampleFilled || (seg.regions.length > 0 && completedSet.size >= seg.regions.length);
        const hdSource = hdPhotoCanvasRef.current || previewImgRef.current;
        const activePalette = seg.effectivePalette;
        const path2Ds = getRegionPath2Ds(seg);
        const sx = targetW / SEG_W;
        const sy = targetH / SEG_H;

        ctx.clearRect(0, 0, targetW, targetH);

        if (allPainted && usePhotoColors && hdSource) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(hdSource, 0, 0, targetW, targetH);
          return;
        }

        if (!allPainted && completedSet.size === 0) return;

        if (usePhotoColors && hdSource) {
          ctx.save();
          ctx.scale(sx, sy);
          ctx.fillStyle = '#000000';
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 0.36;
          ctx.lineJoin = 'round';
          for (const region of seg.regions) {
            if (!allPainted && !completedSet.has(region.id)) continue;
            const p = path2Ds[region.id];
            if (!p) continue;
            ctx.fill(p, 'evenodd');
            ctx.stroke(p);
          }
          ctx.restore();

          ctx.globalCompositeOperation = 'source-in';
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(hdSource, 0, 0, targetW, targetH);
          ctx.globalCompositeOperation = 'source-over';
          return;
        }

        ctx.save();
        ctx.scale(sx, sy);
        ctx.lineWidth = 0.36;
        ctx.lineJoin = 'round';
        for (const region of seg.regions) {
          if (!allPainted && !completedSet.has(region.id)) continue;
          const p = path2Ds[region.id];
          if (!p) continue;
          const sw = getSwatchForLetter(activePalette, region.letter);
          const color =
            region.isDuoSecondary && sw.secondaryHex ? sw.secondaryHex : sw.hex;
          ctx.fillStyle = color;
          ctx.strokeStyle = color;
          ctx.fill(p, 'evenodd');
          ctx.stroke(p);
        }
        ctx.restore();
      },
      [completedSet, sampleFilled, usePhotoColors]
    );

    const strokeVectorInk = useCallback(
      (
        ctx: CanvasRenderingContext2D,
        targetW: number,
        targetH: number,
        seg: SegmentedScene
      ) => {
        if (!seg.contourPathD && !seg.detailPathD) {
          if (inkCanvasRef.current) {
            ctx.drawImage(inkCanvasRef.current, 0, 0, targetW, targetH);
          }
          return;
        }
        ctx.save();
        ctx.scale(targetW / SEG_W, targetH / SEG_H);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (seg.detailPathD) {
          ctx.strokeStyle = '#1E1914';
          ctx.globalAlpha = seg.contourPathD ? 0.86 : 1;
          ctx.lineWidth = seg.contourPathD ? 0.72 : 1.05;
          ctx.stroke(new Path2D(seg.detailPathD));
          ctx.globalAlpha = 1;
        }
        if (seg.contourPathD) {
          ctx.strokeStyle = '#1A1612';
          ctx.lineWidth = 1.1;
          ctx.stroke(new Path2D(seg.contourPathD));
        }
        ctx.restore();
      },
      []
    );

    // Infinite-resolution live SVG vector fill list (0.00px blur at 2000%+ zoom!)
    const paintedVectorPaths = useMemo(() => {
      const seg = segRef.current;
      if (!ready || !seg) return [];
      const allPainted =
        sampleFilled || (seg.regions.length > 0 && completedSet.size >= seg.regions.length);
      if (!allPainted && completedSet.size === 0) return [];
      const activePalette = seg.effectivePalette;
      const out: Array<{ id: number; d: string; color: string }> = [];
      for (const region of seg.regions) {
        if (!allPainted && !completedSet.has(region.id)) continue;
        const d = seg.regionPathDs[region.id];
        if (!d) continue;
        const sw = getSwatchForLetter(activePalette, region.letter);
        const color =
          usePhotoColors && region.trueHex
            ? region.trueHex
            : region.isDuoSecondary && sw.secondaryHex
              ? sw.secondaryHex
              : sw.hex;
        out.push({ id: region.id, d, color });
      }
      return out;
    }, [ready, completedSet, sampleFilled, usePhotoColors]);

    // Infinite-resolution vector SVG highlight overlay for the active color swatch
    const activeHighlight = useMemo(() => {
      const seg = segRef.current;
      if (
        !ready ||
        !seg ||
        sampleFilled ||
        showColorGuide ||
        activeTool === 'eraser' ||
        !activeLetter ||
        completedSet.size >= seg.regions.length
      ) {
        return null;
      }

      const primaryPaths: string[] = [];
      const secondaryPaths: string[] = [];
      for (const region of seg.regions) {
        if (completedSet.has(region.id)) continue;
        if (region.letter !== activeLetter) continue;
        const d = seg.regionPathDs[region.id];
        if (!d) continue;
        if (region.isDuoSecondary) {
          secondaryPaths.push(d);
        } else {
          primaryPaths.push(d);
        }
      }
      if (primaryPaths.length === 0 && secondaryPaths.length === 0) return null;

      const activeSwatch = getSwatchForLetter(seg.effectivePalette, activeLetter);
      const buildStyle = (swatchHex: string, isSecondary: boolean) => {
        const [sr, sg, sb] = hexToRgbTuple(swatchHex);
        const lum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
        const dr = hintActive
          ? isSecondary
            ? Math.round(sr * 0.35 + 24 * 0.65)
            : Math.round(sr * 0.45 + 195 * 0.55)
          : lum > 175
            ? isSecondary
              ? 36
              : 92
            : Math.round(sr * 0.55 + (isSecondary ? 22 : 48) * 0.45);
        const dg = hintActive
          ? isSecondary
            ? Math.round(sg * 0.35 + 130 * 0.65)
            : Math.round(sg * 0.45 + 115 * 0.55)
          : lum > 175
            ? isSecondary
              ? 110
              : 84
            : Math.round(sg * 0.55 + (isSecondary ? 95 : 42) * 0.45);
        const db = hintActive
          ? isSecondary
            ? Math.round(sb * 0.35 + 104 * 0.65)
            : Math.round(sb * 0.45 + 22 * 0.55)
          : lum > 175
            ? isSecondary
              ? 88
              : 76
            : Math.round(sb * 0.55 + (isSecondary ? 76 : 36) * 0.45);

        const wash = hintActive
          ? isSecondary
            ? 'rgba(110, 214, 184, 0.31)'
            : 'rgba(255, 224, 130, 0.32)'
          : lum > 195
            ? isSecondary
              ? 'rgba(42, 127, 98, 0.14)'
              : 'rgba(110, 102, 92, 0.13)'
            : `rgba(${sr}, ${sg}, ${sb}, 0.14)`;
        const dot = hintActive
          ? isSecondary
            ? 'rgba(24, 118, 92, 0.78)'
            : 'rgba(194, 77, 44, 0.76)'
          : `rgba(${dr}, ${dg}, ${db}, 0.62)`;
        const edge = hintActive
          ? isSecondary
            ? 'rgba(18, 104, 80, 0.94)'
            : 'rgba(161, 53, 22, 0.92)'
          : `rgba(${dr}, ${dg}, ${db}, 0.86)`;

        return { wash, dot, edge };
      };

      const spacingP = Math.max(2.6, (hintActive ? 9.5 : 11) / Math.pow(zoom, 0.42));
      const spacingS = Math.max(2.8, (hintActive ? 10.5 : 12) / Math.pow(zoom, 0.42));

      return {
        primaryD: primaryPaths.join(''),
        secondaryD: secondaryPaths.join(''),
        primaryStyle: buildStyle(activeSwatch.hex, false),
        secondaryStyle: activeSwatch.secondaryHex
          ? buildStyle(activeSwatch.secondaryHex, true)
          : null,
        spacingP,
        spacingS,
        dotRP: spacingP * (hintActive ? 0.19 : 0.16),
        diamS: spacingS * (hintActive ? 0.22 : 0.18),
      };
    }, [ready, sampleFilled, showColorGuide, activeTool, activeLetter, completedSet, zoom, hintActive]);

    useImperativeHandle(ref, () => ({
      exportPng(title: string, tier: '4k' | '8k' = '4k') {
        const targetW = tier === '8k' ? EXPORT_8K_W : INK_W;
        const targetH = tier === '8k' ? EXPORT_8K_H : INK_H;
        const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');

        const tryRender = (w: number, h: number, label: string): boolean => {
          const out = document.createElement('canvas');
          out.width = w;
          out.height = h;
          const ctx = out.getContext('2d');
          if (!ctx) return false;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.fillStyle = PARCHMENT_BG;
          ctx.fillRect(0, 0, w, h);

          const seg = segRef.current;
          if (seg) {
            const allDone =
              sampleFilled || (seg.regions.length > 0 && completedSet.size >= seg.regions.length);
            drawPaintedRegions(ctx, w, h, seg);
            if (!(allDone && usePhotoColors && (hdPhotoCanvasRef.current || previewImgRef.current))) {
              strokeVectorInk(ctx, w, h, seg);
            }
          }

          out.toBlob((blob) => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${slug}-${label}.png`;
            a.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 4000);
          }, 'image/png');
          return true;
        };

        if (!tryRender(targetW, targetH, tier)) {
          tryRender(INK_W, INK_H, '4k');
        }
      },
      getSnapshotDataUrl() {
        const out = document.createElement('canvas');
        out.width = 640;
        out.height = 360;
        const ctx = out.getContext('2d');
        if (!ctx) return null;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = PARCHMENT_BG;
        ctx.fillRect(0, 0, out.width, out.height);
        const seg = segRef.current;
        if (seg) {
          const allDone =
            sampleFilled || (seg.regions.length > 0 && completedSet.size >= seg.regions.length);
          drawPaintedRegions(ctx, out.width, out.height, seg);
          if (!(allDone && usePhotoColors && (hdPhotoCanvasRef.current || previewImgRef.current))) {
            strokeVectorInk(ctx, out.width, out.height, seg);
          }
        }
        try {
          return out.toDataURL('image/jpeg', 0.85);
        } catch {
          return null;
        }
      },
      getHighResArtworkDataUrl() {
        const out = document.createElement('canvas');
        out.width = SEG_W;
        out.height = SEG_H;
        const ctx = out.getContext('2d');
        if (!ctx) return null;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = PARCHMENT_BG;
        ctx.fillRect(0, 0, out.width, out.height);
        const seg = segRef.current;
        if (seg) {
          const allDone =
            sampleFilled || (seg.regions.length > 0 && completedSet.size >= seg.regions.length);
          drawPaintedRegions(ctx, out.width, out.height, seg);
          if (!(allDone && usePhotoColors && (hdPhotoCanvasRef.current || previewImgRef.current))) {
            strokeVectorInk(ctx, out.width, out.height, seg);
          }
        }
        try {
          return out.toDataURL('image/png');
        } catch {
          return null;
        }
      },
      zoomIn() {
        const cur = zoomRef.current;
        const step = cur < 2 ? 0.5 : cur < 5 ? 1 : cur < 10 ? 1.5 : 2.5;
        zoomToPoint(cur + step);
      },
      zoomOut() {
        const cur = zoomRef.current;
        const step = cur <= 2 ? 0.5 : cur <= 5 ? 1 : cur <= 10 ? 1.5 : 2.5;
        zoomToPoint(cur - step);
      },
      resetZoom() {
        zoomToPoint(1);
      },
      fillScreen() {
        zoomToPoint(stageSizeRef.current.coverZoom);
      },
      setZoomLevel(nextZoom: number) {
        zoomToPoint(nextZoom);
      },
    }));

    const findRegionAtPoint = (clientX: number, clientY: number): DiscoveredRegion | null => {
      const seg = segRef.current;
      const canvas = paintCanvasRef.current;
      if (!seg || !canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const x = Math.max(0, Math.min(SEG_W - 1, Math.floor(((clientX - rect.left) / rect.width) * SEG_W)));
      const y = Math.max(0, Math.min(SEG_H - 1, Math.floor(((clientY - rect.top) / rect.height) * SEG_H)));

      let id = seg.regionIdMap[y * SEG_W + x];
      const tolerance = Math.max(1.5, Math.round(4.0 / Math.pow(zoomRef.current, 0.52)));
      if (id < 0) {
        outer: for (let r = 1; r <= tolerance; r++) {
          for (let dy = -r; dy <= r; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= SEG_H) continue;
            for (let dx = -r; dx <= r; dx++) {
              const nx = x + dx;
              if (nx < 0 || nx >= SEG_W) continue;
              const cand = seg.regionIdMap[ny * SEG_W + nx];
              if (cand >= 0) {
                id = cand;
                break outer;
              }
            }
          }
        }
      }
      return id >= 0 ? seg.regions[id] ?? null : null;
    };

    const tryDoubleTapZoom = (clientX: number, clientY: number) => {
      const now = Date.now();
      const prev = lastTapRef.current;
      if (prev && now - prev.time < 280 && Math.hypot(clientX - prev.x, clientY - prev.y) < 28) {
        lastTapRef.current = null;
        const scroller = scrollContainerRef.current;
        if (scroller) {
          const rect = scroller.getBoundingClientRect();
          const targetZoom = zoomRef.current > 1.35 ? 1 : 3.5;
          zoomToPoint(targetZoom, clientX - rect.left, clientY - rect.top);
          triggerHaptic(10);
        }
        return true;
      }
      lastTapRef.current = { time: now, x: clientX, y: clientY };
      return false;
    };

    const handleTapRegion = (clientX: number, clientY: number) => {
      if (!ready || showColorGuide) return;
      if (sampleFilled) {
        tryDoubleTapZoom(clientX, clientY);
        return;
      }
      const region = findRegionAtPoint(clientX, clientY);
      if (!region) {
        tryDoubleTapZoom(clientX, clientY);
        return;
      }

      const isDone = completedSet.has(region.id);

      if (activeTool === 'eraser') {
        if (isDone) {
          triggerHaptic(16);
          onToggleRegion(region, 'erase');
        }
        return;
      }

      if (isDone) {
        tryDoubleTapZoom(clientX, clientY);
        return;
      }

      lastTapRef.current = null;
      if (guideOn && (!activeLetter || region.letter !== activeLetter)) {
        const canvas = paintCanvasRef.current;
        if (canvas) {
          const rect = canvas.getBoundingClientRect();
          const xPct = ((clientX - rect.left) / rect.width) * 100;
          const yPct = ((clientY - rect.top) / rect.height) * 100;
          setRipple({ id: Date.now(), xPct, yPct });
          window.setTimeout(() => {
            setRipple((curr) => (curr && Date.now() - curr.id >= 420 ? null : curr));
          }, 480);
        }
        triggerHaptic([14, 24, 14]);
        onMismatch(region.letter);
        return;
      }

      triggerHaptic(8);
      if (hintActive) onHintUsed();
      onToggleRegion(region, 'fill');
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!ready) return;
      const scroller = scrollContainerRef.current;
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore unsupported pointer capture
      }

      if (activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        pinchRef.current = { startDist: Math.max(12, dist), startZoom: zoomRef.current };
        dragRef.current = null;
        suppressTapRef.current = true;
        setIsPanning(true);
        return;
      }

      if (activePointersRef.current.size === 1) {
        suppressTapRef.current = false;
        dragRef.current = {
          pointerId: e.pointerId,
          startX: e.clientX,
          startY: e.clientY,
          scrollLeft: scroller?.scrollLeft ?? 0,
          scrollTop: scroller?.scrollTop ?? 0,
          moved: false,
        };
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      if (activePointersRef.current.size === 2 && pinchRef.current && scrollContainerRef.current) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const rect = scrollContainerRef.current.getBoundingClientRect();
        const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
        const ratio = dist / pinchRef.current.startDist;
        zoomToPoint(pinchRef.current.startZoom * ratio, midX, midY);
        return;
      }

      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId || zoomRef.current <= 1) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) >= 6) {
        drag.moved = true;
        setIsPanning(true);
      }
      if (drag.moved && scrollContainerRef.current) {
        scrollContainerRef.current.scrollLeft = drag.scrollLeft - dx;
        scrollContainerRef.current.scrollTop = drag.scrollTop - dy;
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size < 2) pinchRef.current = null;

      const drag = dragRef.current;
      dragRef.current = null;
      if (activePointersRef.current.size === 0) setIsPanning(false);

      if (!suppressTapRef.current && drag && drag.pointerId === e.pointerId && !drag.moved) {
        handleTapRegion(e.clientX, e.clientY);
      }
      if (activePointersRef.current.size === 0) suppressTapRef.current = false;
    };

    const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size < 2) pinchRef.current = null;
      dragRef.current = null;
      if (activePointersRef.current.size === 0) {
        setIsPanning(false);
        suppressTapRef.current = false;
      }
    };

    // Infinite-resolution vector SVG numbers rendered in two passes (active on top)
    const { inactiveLabels, activeLabels } = useMemo(() => {
      const inactive: {
        region: DiscoveredRegion;
        label: string;
        fontSize: number;
        strokeW: number;
      }[] = [];
      const active: {
        region: DiscoveredRegion;
        label: string;
        fontSize: number;
        strokeW: number;
        ringR: number;
        ringStroke: number;
        isSecondary: boolean;
      }[] = [];

      if (!ready || !guideOn || showColorGuide || sampleFilled) {
        return { inactiveLabels: inactive, activeLabels: active };
      }

      const zoomScale = 1 / Math.pow(zoom, 0.44);
      const minRadInactive = Math.max(0.8, 5.2 / zoom);
      const minRadActive = Math.max(0.6, 3.6 / zoom);

      for (const region of regions) {
        if (completedSet.has(region.id)) continue;

        const isActive = activeLetter !== null && region.letter === activeLetter;
        const isSecondary = Boolean(isActive && region.isDuoSecondary);
        if (region.innerRadius < (isActive ? minRadActive : minRadInactive)) continue;

        const label = letterToNumber(region.letter);
        const digitScale = label.length >= 3 ? 0.68 : label.length === 2 ? 0.82 : 1;
        const baseSize = Math.max(7.6, Math.min(22, region.innerRadius * 0.92));
        const fitSize = Math.max(3.6, Math.min(baseSize, region.innerRadius * 1.38));

        if (isActive) {
          const fontSize = Math.max(2.4, fitSize * zoomScale * 1.12 * digitScale);
          active.push({
            region,
            label,
            fontSize,
            strokeW: Math.max(0.55, fontSize * 0.34),
            ringR: Math.max(fontSize * 0.95, 5.8 / Math.pow(zoom, 0.42)),
            ringStroke: Math.max(0.45, 1.8 / Math.pow(zoom, 0.52)),
            isSecondary,
          });
        } else {
          const fontSize = Math.max(2.2, fitSize * zoomScale * digitScale);
          inactive.push({
            region,
            label,
            fontSize,
            strokeW: Math.max(0.48, fontSize * 0.29),
          });
        }
      }

      return { inactiveLabels: inactive, activeLabels: active };
    }, [ready, guideOn, showColorGuide, sampleFilled, regions, completedSet, activeLetter, zoom]);

    const cursorClass = isPanning
      ? 'cursor-grabbing'
      : activeTool === 'eraser'
        ? 'cursor-cell'
        : zoom > 1
          ? 'cursor-grab'
          : 'cursor-pointer';

    return (
      <div
        ref={scrollContainerRef}
        className="relative w-full h-full overflow-auto bg-[#F3ECE0] dark:bg-[#1B1915] touch-none overscroll-none"
      >
        {/* flex + m-auto centers cleanly at Fit and collapses smoothly to 0 to cover full screen on zoom */}
        <div className="flex min-w-full min-h-full">
          <div
            ref={stageElRef}
            style={{ width: `${stageW}px`, height: `${stageH}px` }}
            className="relative m-auto shrink-0 rounded-none bg-[#FAF6EE] border border-outline-variant/60 select-none overflow-hidden will-change-transform"
          >
            {/* Exact 1:1 artwork match: painted regions reveal genuine original photo pixels clipped to infinite-resolution Bézier paths (0% color shown before painting!) */}
            {showExactCompletePhoto && scene.previewImage ? (
              <img
                src={scene.previewImage}
                alt={scene.title}
                draggable={false}
                className="absolute inset-0 w-full h-full object-fill pointer-events-none block select-none"
              />
            ) : paintedVectorPaths.length > 0 && (
              <svg
                viewBox={`0 0 ${SEG_W} ${SEG_H}`}
                preserveAspectRatio="none"
                aria-hidden="true"
                shapeRendering="geometricPrecision"
                className="absolute inset-0 w-full h-full pointer-events-none block select-none"
              >
                {usePhotoColors && scene.previewImage && (
                  <defs>
                    <clipPath id="cq-photo-clip" clipPathUnits="userSpaceOnUse">
                      {paintedVectorPaths.map((item) => (
                        <path key={item.id} d={item.d} clipRule="evenodd" />
                      ))}
                    </clipPath>
                  </defs>
                )}
                {/* Seam-seal base fills guarantee 0.000px gaps between adjacent painted shapes */}
                {paintedVectorPaths.map((item) => (
                  <path
                    key={item.id}
                    d={item.d}
                    fill={item.color}
                    stroke={item.color}
                    strokeWidth={0.45}
                    strokeLinejoin="round"
                    fillRule="evenodd"
                  />
                ))}
                {/* Genuine exact photo pixels clipped cleanly inside painted regions */}
                {usePhotoColors && scene.previewImage && (
                  <image
                    href={scene.previewImage}
                    x={0}
                    y={0}
                    width={SEG_W}
                    height={SEG_H}
                    preserveAspectRatio="none"
                    clipPath="url(#cq-photo-clip)"
                  />
                )}
              </svg>
            )}

            {/* Transparent pointer-event hit target for pixel-accurate region taps & panning */}
            <canvas
              ref={paintCanvasRef}
              width={1}
              height={1}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              className={`absolute inset-0 w-full h-full block select-none touch-none ${cursorClass}`}
            />

            {/* Infinite-resolution vector SVG dotted highlight overlay for the currently selected color */}
            {activeHighlight && (
              <svg
                viewBox={`0 0 ${SEG_W} ${SEG_H}`}
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
                shapeRendering="geometricPrecision"
                className={`absolute inset-0 w-full h-full pointer-events-none block select-none ${
                  hintActive ? 'hint-dot-pulse' : ''
                }`}
              >
                <defs>
                  {activeHighlight.primaryD && (
                    <pattern
                      id="cq-dot-primary"
                      patternUnits="userSpaceOnUse"
                      width={activeHighlight.spacingP}
                      height={activeHighlight.spacingP}
                    >
                      <rect
                        width={activeHighlight.spacingP}
                        height={activeHighlight.spacingP}
                        fill={activeHighlight.primaryStyle.wash}
                      />
                      <circle
                        cx={activeHighlight.spacingP * 0.25}
                        cy={activeHighlight.spacingP * 0.25}
                        r={activeHighlight.dotRP}
                        fill={activeHighlight.primaryStyle.dot}
                      />
                      <circle
                        cx={activeHighlight.spacingP * 0.75}
                        cy={activeHighlight.spacingP * 0.75}
                        r={activeHighlight.dotRP}
                        fill={activeHighlight.primaryStyle.dot}
                      />
                    </pattern>
                  )}
                  {activeHighlight.secondaryD && activeHighlight.secondaryStyle && (
                    <pattern
                      id="cq-dot-secondary"
                      patternUnits="userSpaceOnUse"
                      width={activeHighlight.spacingS}
                      height={activeHighlight.spacingS}
                    >
                      <rect
                        width={activeHighlight.spacingS}
                        height={activeHighlight.spacingS}
                        fill={activeHighlight.secondaryStyle.wash}
                      />
                      <polygon
                        points={`${activeHighlight.spacingS * 0.5},${activeHighlight.spacingS * 0.5 - activeHighlight.diamS} ${activeHighlight.spacingS * 0.5 + activeHighlight.diamS},${activeHighlight.spacingS * 0.5} ${activeHighlight.spacingS * 0.5},${activeHighlight.spacingS * 0.5 + activeHighlight.diamS} ${activeHighlight.spacingS * 0.5 - activeHighlight.diamS},${activeHighlight.spacingS * 0.5}`}
                        fill={activeHighlight.secondaryStyle.dot}
                      />
                    </pattern>
                  )}
                </defs>
                {activeHighlight.primaryD && (
                  <path
                    d={activeHighlight.primaryD}
                    fill="url(#cq-dot-primary)"
                    fillRule="evenodd"
                    stroke={activeHighlight.primaryStyle.edge}
                    strokeWidth={hintActive ? 1.8 : 1.3}
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {activeHighlight.secondaryD && activeHighlight.secondaryStyle && (
                  <path
                    d={activeHighlight.secondaryD}
                    fill="url(#cq-dot-secondary)"
                    fillRule="evenodd"
                    stroke={activeHighlight.secondaryStyle.edge}
                    strokeWidth={hintActive ? 1.8 : 1.3}
                    strokeDasharray="3 5"
                    strokeDashoffset="4"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
            )}

            {/* Fallback 4K raster ink overlay (hidden whenever live infinite-resolution vector ink or complete exact photo is shown) */}
            <canvas
              ref={inkCanvasRef}
              width={INK_W}
              height={INK_H}
              className={`absolute inset-0 w-full h-full pointer-events-none block transition-opacity duration-300 ${
                hasVectorInk || showExactCompletePhoto ? 'opacity-0' : 'opacity-100'
              }`}
            />

            {/* Infinite-resolution dual vector ink layers: continuous photo-matched details + crisp primary region contours */}
            {hasVectorInk && !showExactCompletePhoto && (
              <svg
                viewBox={`0 0 ${SEG_W} ${SEG_H}`}
                preserveAspectRatio="none"
                aria-hidden="true"
                shapeRendering="geometricPrecision"
                className="absolute inset-0 w-full h-full pointer-events-none block select-none transition-opacity duration-300"
              >
                {detailPathD && (
                  <path
                    d={detailPathD}
                    fill="none"
                    stroke="#1E1914"
                    strokeOpacity={contourPathD ? 0.78 : 1}
                    strokeWidth={contourPathD ? 0.72 : 1.05}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {contourPathD && (
                  <path
                    d={contourPathD}
                    fill="none"
                    stroke="#1A1612"
                    strokeWidth={1.12}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
            )}

            {/* Infinite-resolution vector SVG number labels */}
            {(inactiveLabels.length > 0 || activeLabels.length > 0) && (
              <svg
                viewBox={`0 0 ${SEG_W} ${SEG_H}`}
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
                className="absolute inset-0 w-full h-full pointer-events-none block select-none"
                style={{ textRendering: 'geometricPrecision' }}
              >
                {inactiveLabels.map(({ region, label, fontSize, strokeW }) => (
                  <text
                    key={region.id}
                    x={region.labelX}
                    y={region.labelY}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
                    fontWeight={700}
                    fontSize={fontSize}
                    fill="#29231D"
                    fillOpacity={0.86}
                    stroke="#FFFBF2"
                    strokeOpacity={0.96}
                    strokeWidth={strokeW}
                    strokeLinejoin="round"
                    paintOrder="stroke fill"
                  >
                    {label}
                  </text>
                ))}

                {activeLabels.map(
                  ({ region, label, fontSize, strokeW, ringR, ringStroke, isSecondary }) => (
                    <g key={region.id}>
                      {hintActive && (
                        <circle
                          cx={region.labelX}
                          cy={region.labelY}
                          r={ringR}
                          fill={
                            isSecondary
                              ? 'rgba(209, 250, 229, 0.94)'
                              : 'rgba(255, 244, 206, 0.94)'
                          }
                          stroke={isSecondary ? '#2A7F62' : '#C24D2C'}
                          strokeWidth={ringStroke}
                        />
                      )}
                    <text
                      x={region.labelX}
                      y={region.labelY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
                      fontWeight={800}
                      fontSize={fontSize}
                      fill="#110E0B"
                      stroke="#FFFFFF"
                      strokeWidth={strokeW}
                      strokeLinejoin="round"
                      paintOrder="stroke fill"
                    >
                      {label}
                    </text>
                  </g>
                ))}
              </svg>
            )}

            {/* Subtle mismatch tap ring feedback */}
            {ripple && (
              <span
                key={ripple.id}
                style={{ left: `${ripple.xPct}%`, top: `${ripple.yPct}%` }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full border-2 border-primary bg-primary/15 animate-ping"
              />
            )}

            {/* Clean monochrome loading state so zero color appears before painting */}
            {!ready && !loadError && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#FAF6EE] pointer-events-none">
                <div className="relative z-10 px-4 py-2 rounded-full bg-surface-lowest/95 border border-outline-variant text-[12px] font-semibold text-ink shadow-sm">
                  Preparing Ultra-HD artwork…
                </div>
              </div>
            )}

            {/* Graceful error fallback if an image ever fails */}
            {loadError && (
              <div className="absolute inset-0 flex items-center justify-center bg-surface-low p-6 text-center">
                <div className="max-w-sm px-5 py-4 rounded-none bg-surface-lowest border border-outline-variant shadow-sm">
                  <p className="text-[14px] font-semibold text-ink">{loadError}</p>
                </div>
              </div>
            )}

            {/* Full native-resolution color reference peek overlay aligned 0.00px edge-to-edge */}
            {showColorGuide && scene.previewImage && (
              <img
                src={scene.previewImage}
                alt={`${scene.title} color reference`}
                draggable={false}
                className="absolute inset-0 w-full h-full object-fill pointer-events-none"
              />
            )}
          </div>
        </div>
      </div>
    );
  }
);

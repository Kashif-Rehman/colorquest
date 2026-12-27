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

const PARCHMENT_BG = '#FAF6EE';
const SEG_CACHE_VER = 'v15';
const MAX_CACHE_ENTRIES = 3;

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 12;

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

function hexToAbgr(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  const r = Number.isNaN(n) ? 161 : (n >> 16) & 255;
  const g = Number.isNaN(n) ? 53 : (n >> 8) & 255;
  const b = Number.isNaN(n) ? 22 : n & 255;
  return (255 << 24) | (b << 16) | (g << 8) | r;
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

function makeAbgr(r: number, g: number, b: number, a = 255): number {
  return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
}

/**
 * Paint or erase a single discovered region's pixels cleanly (with 2px ink-edge tuck
 * so fills sit solidly underneath crisp 4K dark outlines with zero white halos or slivers).
 */
function paintRegionPixels(
  buffer: Uint32Array,
  wallMap: Uint8Array,
  region: DiscoveredRegion,
  abgr: number,
  tuckBorder: boolean
) {
  const px = region.pixels;
  for (let i = 0; i < px.length; i++) {
    buffer[px[i]] = abgr;
  }

  if (tuckBorder) {
    const minY = Math.max(2, region.minY - 2);
    const maxY = Math.min(SEG_H - 3, region.maxY + 2);
    const minX = Math.max(2, region.minX - 2);
    const maxX = Math.min(SEG_W - 3, region.maxX + 2);
    for (let i = 0; i < px.length; i++) {
      const idx = px[i];
      const y = (idx / SEG_W) | 0;
      const x = idx - y * SEG_W;
      if (y < minY || y > maxY || x < minX || x > maxX) continue;
      // Cardinal 1px tuck
      const l = idx - 1;
      const r = idx + 1;
      const t = idx - SEG_W;
      const b = idx + SEG_W;
      if (wallMap[l] === 1) {
        buffer[l] = abgr;
        if (wallMap[l - 1] === 1) buffer[l - 1] = abgr;
      }
      if (wallMap[r] === 1) {
        buffer[r] = abgr;
        if (wallMap[r + 1] === 1) buffer[r + 1] = abgr;
      }
      if (wallMap[t] === 1) {
        buffer[t] = abgr;
        if (wallMap[t - SEG_W] === 1) buffer[t - SEG_W] = abgr;
      }
      if (wallMap[b] === 1) {
        buffer[b] = abgr;
        if (wallMap[b + SEG_W] === 1) buffer[b + SEG_W] = abgr;
      }
      // Diagonal 1px tuck to eliminate corner pinholes
      if (wallMap[t - 1] === 1) buffer[t - 1] = abgr;
      if (wallMap[t + 1] === 1) buffer[t + 1] = abgr;
      if (wallMap[b - 1] === 1) buffer[b - 1] = abgr;
      if (wallMap[b + 1] === 1) buffer[b + 1] = abgr;
    }
  }
}

/**
 * Copy 100% bit-exact RGB pixels straight from the original photo for a region and its
 * tucked 2px ink-edge halo — zero color drift, zero lost shading, zero missing bits!
 */
function paintRegionFromPhoto(
  buffer: Uint32Array,
  wallMap: Uint8Array,
  region: DiscoveredRegion,
  photoPixels: Uint32Array
) {
  const px = region.pixels;
  for (let i = 0; i < px.length; i++) {
    const idx = px[i];
    buffer[idx] = photoPixels[idx];
  }

  const minY = Math.max(2, region.minY - 2);
  const maxY = Math.min(SEG_H - 3, region.maxY + 2);
  const minX = Math.max(2, region.minX - 2);
  const maxX = Math.min(SEG_W - 3, region.maxX + 2);
  for (let i = 0; i < px.length; i++) {
    const idx = px[i];
    const y = (idx / SEG_W) | 0;
    const x = idx - y * SEG_W;
    if (y < minY || y > maxY || x < minX || x > maxX) continue;
    const l = idx - 1;
    const r = idx + 1;
    const t = idx - SEG_W;
    const b = idx + SEG_W;
    if (wallMap[l] === 1) {
      buffer[l] = photoPixels[l];
      if (wallMap[l - 1] === 1) buffer[l - 1] = photoPixels[l - 1];
    }
    if (wallMap[r] === 1) {
      buffer[r] = photoPixels[r];
      if (wallMap[r + 1] === 1) buffer[r + 1] = photoPixels[r + 1];
    }
    if (wallMap[t] === 1) {
      buffer[t] = photoPixels[t];
      if (wallMap[t - SEG_W] === 1) buffer[t - SEG_W] = photoPixels[t - SEG_W];
    }
    if (wallMap[b] === 1) {
      buffer[b] = photoPixels[b];
      if (wallMap[b + SEG_W] === 1) buffer[b + SEG_W] = photoPixels[b + SEG_W];
    }
    if (wallMap[t - 1] === 1) buffer[t - 1] = photoPixels[t - 1];
    if (wallMap[t + 1] === 1) buffer[t + 1] = photoPixels[t + 1];
    if (wallMap[b - 1] === 1) buffer[b - 1] = photoPixels[b - 1];
    if (wallMap[b + 1] === 1) buffer[b + 1] = photoPixels[b + 1];
  }
}

/**
 * Draw crisp diagonal polka-dot stipple + dotted border contour over a region
 * so the user immediately spots every area matching the selected color.
 */
function paintDottedHighlightRegion(
  buffer: Uint32Array,
  regionIdMap: Int32Array,
  region: DiscoveredRegion,
  washAbgr: number,
  dotAbgr: number,
  edgeAbgr: number,
  hintActive: boolean
) {
  const px = region.pixels;
  const rid = region.id;
  const spacing = hintActive ? 9 : 10;
  const halfSpacing = Math.floor(spacing / 2);
  const dotRadiusSq = hintActive ? 3.8 : 2.9;

  for (let i = 0; i < px.length; i++) {
    const idx = px[i];
    const y = (idx / SEG_W) | 0;
    const x = idx - y * SEG_W;

    // Check if pixel lies on the region's perimeter (for crisp dotted outline!)
    const isEdge =
      x === 0 ||
      x === SEG_W - 1 ||
      y === 0 ||
      y === SEG_H - 1 ||
      regionIdMap[idx - 1] !== rid ||
      regionIdMap[idx + 1] !== rid ||
      regionIdMap[idx - SEG_W] !== rid ||
      regionIdMap[idx + SEG_W] !== rid;

    if (isEdge) {
      // Crisp dotted dashed outline around the exact shape
      if (((x + y) & 7) < 4) {
        buffer[idx] = edgeAbgr;
      } else {
        buffer[idx] = washAbgr;
      }
      continue;
    }

    // Staggered diagonal polka-dot grid inside the shape
    const rowBand = Math.floor(y / spacing);
    const gx = ((x + (rowBand & 1) * halfSpacing) % spacing) - halfSpacing;
    const gy = (y % spacing) - halfSpacing;
    if (gx * gx + gy * gy <= dotRadiusSq) {
      buffer[idx] = dotAbgr;
    } else {
      buffer[idx] = washAbgr;
    }
  }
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
    const highlightCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const segRef = useRef<SegmentedScene | null>(null);
    const previewImgRef = useRef<HTMLImageElement | null>(null);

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
    const [isPanning, setIsPanning] = useState(false);
    const [ripple, setRipple] = useState<TapRipple | null>(null);

    const completedSet = useMemo(() => new Set(completedIds), [completedIds]);
    const isComplete = regions.length > 0 && completedSet.size >= regions.length;
    const showPurePhoto = Boolean(
      (isComplete || sampleFilled) && usePhotoColors && hasPreviewImg
    );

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
      segRef.current = null;
      previewImgRef.current = null;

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
        setHasPreviewImg(Boolean(prevImg));

        const inkCanvas = inkCanvasRef.current;
        if (inkCanvas) {
          const iCtx = inkCanvas.getContext('2d');
          if (iCtx) {
            iCtx.clearRect(0, 0, INK_W, INK_H);
            iCtx.putImageData(seg.inkImageData, 0, 0);
          }
        }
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

    // Repaint filled regions (100% bit-exact photo pixels when Original Photo Colors is active!)
    const redrawPaintLayer = useCallback(() => {
      const seg = segRef.current;
      const paintCanvas = paintCanvasRef.current;
      if (!seg || !paintCanvas) return;
      const ctx = paintCanvas.getContext('2d');
      if (!ctx) return;

      const allPainted = seg.regions.length > 0 && completedSet.size >= seg.regions.length;
      if ((sampleFilled || (allPainted && usePhotoColors)) && previewImgRef.current) {
        // Pure spotless original photo with zero missing bits and zero color drift!
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, SEG_W, SEG_H);
        ctx.drawImage(previewImgRef.current, 0, 0, SEG_W, SEG_H);
        return;
      }

      const imgData = ctx.createImageData(SEG_W, SEG_H);
      const buf = new Uint32Array(imgData.data.buffer);
      const activePalette = seg.effectivePalette;
      const useExactPhotoBits = Boolean(usePhotoColors && seg.photoPixels);

      if (allPainted) {
        if (useExactPhotoBits && seg.photoPixels) {
          buf.set(seg.photoPixels);
        } else {
          // Stylized palette mode: every single pixel (921,600 / 921,600) is painted seamlessly
          const colorByRegionId = new Uint32Array(seg.regions.length);
          for (let i = 0; i < seg.regions.length; i++) {
            colorByRegionId[i] = hexToAbgr(
              getSwatchForLetter(activePalette, seg.regions[i].letter).hex
            );
          }
          const ownerMap = seg.fullOwnerMap;
          for (let i = 0; i < buf.length; i++) {
            const owner = ownerMap[i];
            if (owner >= 0 && owner < colorByRegionId.length) {
              buf[i] = colorByRegionId[owner];
            }
          }
        }
      } else {
        for (const region of seg.regions) {
          if (!completedSet.has(region.id)) continue;
          if (useExactPhotoBits && seg.photoPixels) {
            paintRegionFromPhoto(buf, seg.wallMap, region, seg.photoPixels);
          } else {
            const abgr = hexToAbgr(getSwatchForLetter(activePalette, region.letter).hex);
            paintRegionPixels(buf, seg.wallMap, region, abgr, true);
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
    }, [completedSet, sampleFilled, palette, usePhotoColors]);

    // Redraw crisp dotted polka-dot highlight over every uncolored area matching selected color
    const redrawHighlightLayer = useCallback(() => {
      const seg = segRef.current;
      const hCanvas = highlightCanvasRef.current;
      if (!seg || !hCanvas) return;
      const ctx = hCanvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, SEG_W, SEG_H);
      if (
        sampleFilled ||
        showColorGuide ||
        activeTool === 'eraser' ||
        !activeLetter ||
        completedSet.size >= seg.regions.length
      ) {
        return;
      }

      const swatchHex = getSwatchForLetter(seg.effectivePalette, activeLetter).hex;
      const [sr, sg, sb] = hexToRgbTuple(swatchHex);
      const lum = 0.299 * sr + 0.587 * sg + 0.114 * sb;

      // Ensure dots stay crisp & unmistakable even for very pale/white swatches
      const dr = hintActive ? Math.round(sr * 0.45 + 195 * 0.55) : lum > 175 ? 92 : Math.round(sr * 0.55 + 48 * 0.45);
      const dg = hintActive ? Math.round(sg * 0.45 + 115 * 0.55) : lum > 175 ? 84 : Math.round(sg * 0.55 + 42 * 0.45);
      const db = hintActive ? Math.round(sb * 0.45 + 22 * 0.55) : lum > 175 ? 76 : Math.round(sb * 0.55 + 36 * 0.45);

      const washAbgr = hintActive
        ? makeAbgr(255, 224, 130, 82)
        : lum > 195
          ? makeAbgr(110, 102, 92, 34)
          : makeAbgr(sr, sg, sb, 34);
      const dotAbgr = hintActive ? makeAbgr(194, 77, 44, 195) : makeAbgr(dr, dg, db, 155);
      const edgeAbgr = hintActive ? makeAbgr(161, 53, 22, 235) : makeAbgr(dr, dg, db, 215);

      const imgData = ctx.createImageData(SEG_W, SEG_H);
      const buf = new Uint32Array(imgData.data.buffer);
      let drewAny = false;

      for (const region of seg.regions) {
        if (completedSet.has(region.id)) continue;
        if (region.letter !== activeLetter) continue;
        drewAny = true;
        paintDottedHighlightRegion(
          buf,
          seg.regionIdMap,
          region,
          washAbgr,
          dotAbgr,
          edgeAbgr,
          hintActive
        );
      }

      if (drewAny) {
        ctx.putImageData(imgData, 0, 0);
      }
    }, [completedSet, sampleFilled, showColorGuide, activeTool, activeLetter, palette, hintActive]);

    useEffect(() => {
      if (!ready) return;
      redrawPaintLayer();
    }, [ready, redrawPaintLayer]);

    useEffect(() => {
      if (!ready) return;
      redrawHighlightLayer();
    }, [ready, redrawHighlightLayer]);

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
          const allDone =
            (segRef.current && segRef.current.regions.length > 0 && completedSet.size >= segRef.current.regions.length) ||
            sampleFilled;
          if (allDone && usePhotoColors && previewImgRef.current) {
            ctx.drawImage(previewImgRef.current, 0, 0, w, h);
          } else {
            if (paintCanvasRef.current) ctx.drawImage(paintCanvasRef.current, 0, 0, w, h);
            if (inkCanvasRef.current) ctx.drawImage(inkCanvasRef.current, 0, 0, w, h);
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
        const allDone =
          (segRef.current && segRef.current.regions.length > 0 && completedSet.size >= segRef.current.regions.length) ||
          sampleFilled;
        if (allDone && usePhotoColors && previewImgRef.current) {
          ctx.drawImage(previewImgRef.current, 0, 0, out.width, out.height);
        } else {
          if (paintCanvasRef.current) ctx.drawImage(paintCanvasRef.current, 0, 0, out.width, out.height);
          if (inkCanvasRef.current) ctx.drawImage(inkCanvasRef.current, 0, 0, out.width, out.height);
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
        const allDone =
          (segRef.current && segRef.current.regions.length > 0 && completedSet.size >= segRef.current.regions.length) ||
          sampleFilled;
        if (allDone && usePhotoColors && previewImgRef.current) {
          ctx.drawImage(previewImgRef.current, 0, 0, out.width, out.height);
        } else {
          if (paintCanvasRef.current) ctx.drawImage(paintCanvasRef.current, 0, 0, out.width, out.height);
          if (inkCanvasRef.current) ctx.drawImage(inkCanvasRef.current, 0, 0, out.width, out.height);
        }
        try {
          return out.toDataURL('image/png');
        } catch {
          return null;
        }
      },
      zoomIn() {
        const cur = zoomRef.current;
        const step = cur < 2 ? 0.5 : cur < 5 ? 1 : 1.5;
        zoomToPoint(cur + step);
      },
      zoomOut() {
        const cur = zoomRef.current;
        const step = cur <= 2 ? 0.5 : cur <= 5 ? 1 : 1.5;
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
      const tolerance = Math.max(1, Math.round(3.5 / Math.pow(zoomRef.current, 0.58)));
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

    const handleTapRegion = (clientX: number, clientY: number) => {
      if (!ready || showColorGuide || sampleFilled) return;
      const region = findRegionAtPoint(clientX, clientY);
      if (!region) return;

      const isDone = completedSet.has(region.id);

      if (activeTool === 'eraser') {
        if (isDone) onToggleRegion(region, 'erase');
        return;
      }

      if (isDone) return;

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
        onMismatch(region.letter);
        return;
      }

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
        className="relative w-full h-full overflow-auto bg-[#F3ECE0] dark:bg-[#1B1915] touch-none"
      >
        {/* flex + m-auto centers cleanly at Fit and collapses smoothly to 0 to cover full screen on zoom */}
        <div className="flex min-w-full min-h-full">
          <div
            ref={stageElRef}
            style={{ width: `${stageW}px`, height: `${stageH}px` }}
            className="relative m-auto shrink-0 rounded-none bg-[#FAF6EE] border border-outline-variant/60 select-none overflow-hidden"
          >
            {/* Paint fill layer */}
            <canvas
              ref={paintCanvasRef}
              width={SEG_W}
              height={SEG_H}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              className={`absolute inset-0 w-full h-full block select-none touch-none ${cursorClass}`}
            />

            {/* Dotted highlight overlay for the currently selected color */}
            <canvas
              ref={highlightCanvasRef}
              width={SEG_W}
              height={SEG_H}
              className={`absolute inset-0 w-full h-full pointer-events-none block ${hintActive ? 'hint-dot-pulse' : ''}`}
            />

            {/* True 4K (3840x2160) transparent black-ink outlines (fades out cleanly at 100% photo completion) */}
            <canvas
              ref={inkCanvasRef}
              width={INK_W}
              height={INK_H}
              className={`absolute inset-0 w-full h-full pointer-events-none block transition-opacity duration-300 ${
                showPurePhoto ? 'opacity-0' : 'opacity-100'
              }`}
            />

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

                {activeLabels.map(({ region, label, fontSize, strokeW, ringR, ringStroke }) => (
                  <g key={region.id}>
                    {hintActive && (
                      <circle
                        cx={region.labelX}
                        cy={region.labelY}
                        r={ringR}
                        fill="rgba(255, 244, 206, 0.94)"
                        stroke="#C24D2C"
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

            {/* Initial loading preview */}
            {!ready && !loadError && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#FAF6EE]/85 pointer-events-none">
                {scene.lineArtImage && (
                  <img
                    src={scene.lineArtImage}
                    alt={scene.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-50"
                  />
                )}
                <div className="relative z-10 px-4 py-2 rounded-full bg-surface-lowest/95 border border-outline-variant text-[12px] font-semibold text-ink shadow-sm">
                  Preparing crisp artwork…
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

            {/* Full native-resolution color reference peek overlay */}
            {showColorGuide && scene.previewImage && (
              <img
                src={scene.previewImage}
                alt={`${scene.title} color reference`}
                className="absolute inset-0 w-full h-full object-cover pointer-events-none opacity-92"
              />
            )}
          </div>
        </div>
      </div>
    );
  }
);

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
import { LetterCode, PaintTool, PaletteDef } from '../types';
import { getSwatchForLetter, letterToNumber } from '../data/palettes';
import { DiscoveredRegion } from '../utils/segmentScene';
import {
  PureVectorScene,
  VECTOR_H,
  VECTOR_W,
  renderVectorSceneToSvgString,
} from '../data/vectorScenes';
import { IllustratedCanvasHandle, MAX_ZOOM, MIN_ZOOM } from './IllustratedCanvas';

function triggerHaptic(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported vibration API
  }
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
      : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [194, 77, 44];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

interface PureVectorCanvasProps {
  vectorScene: PureVectorScene;
  palette: PaletteDef;
  useAuthoredColors: boolean;
  completedIds: number[];
  sampleFilled: boolean;
  activeTool: PaintTool;
  activeLetter: LetterCode | null;
  guideOn: boolean;
  showColorGuide: boolean;
  hintActive: boolean;
  zoom: number;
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

export const PureVectorCanvas = forwardRef<IllustratedCanvasHandle, PureVectorCanvasProps>(
  function PureVectorCanvas(
    {
      vectorScene,
      palette,
      useAuthoredColors,
      completedIds,
      sampleFilled,
      activeTool,
      activeLetter,
      guideOn,
      showColorGuide,
      hintActive,
      zoom,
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
    const svgRef = useRef<SVGSVGElement | null>(null);
    const zoomRef = useRef(zoom);
    zoomRef.current = zoom;
    const onZoomChangeRef = useRef(onZoomChange);
    onZoomChangeRef.current = onZoomChange;
    const onCoverZoomChangeRef = useRef(onCoverZoomChange);
    onCoverZoomChangeRef.current = onCoverZoomChange;
    const onRegionsReadyRef = useRef(onRegionsReady);
    onRegionsReadyRef.current = onRegionsReady;

    const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
    const [isPanning, setIsPanning] = useState(false);
    const [ripple, setRipple] = useState<TapRipple | null>(null);

    const anchorRef = useRef<{ nx: number; ny: number; fx: number; fy: number } | null>(null);
    const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
    const dragRef = useRef<{
      pointerId: number;
      startX: number;
      startY: number;
      scrollLeft: number;
      scrollTop: number;
      moved: boolean;
    } | null>(null);
    const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);
    const suppressTapRef = useRef(false);
    const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

    const completedSet = useMemo(() => new Set(completedIds), [completedIds]);
    const vecW = vectorScene.width ?? VECTOR_W;
    const vecH = vectorScene.height ?? VECTOR_H;
    const coordScale = Math.max(vecW, vecH) / 1200;
    const isAllComplete =
      sampleFilled ||
      (vectorScene.shapes.length > 0 && completedSet.size >= vectorScene.shapes.length);

    // Map pure vector shapes into DiscoveredRegion descriptors so PaintingStudioView stays unified
    const discoveredRegions = useMemo<DiscoveredRegion[]>(
      () =>
        vectorScene.shapes.map((sh) => ({
          id: sh.id,
          letter: sh.letter,
          area: Math.round(sh.labelSize * sh.labelSize * 6),
          labelX: sh.labelX,
          labelY: sh.labelY,
          innerRadius: sh.labelSize,
          minX: 0,
          minY: 0,
          maxX: vecW,
          maxY: vecH,
          pixels: new Int32Array(0),
          trueHex: sh.swatchHex,
        })),
      [vectorScene, vecW, vecH]
    );

    const effectivePalette = useAuthoredColors ? vectorScene.palette : palette;

    useLayoutEffect(() => {
      onRegionsReadyRef.current(discoveredRegions, effectivePalette);
    }, [discoveredRegions, effectivePalette]);

    useEffect(() => {
      const scroller = scrollContainerRef.current;
      if (!scroller) return;
      const update = () => {
        const w = scroller.clientWidth;
        const h = scroller.clientHeight;
        if (w <= 0 || h <= 0) return;
        setViewportSize({ w, h });
        const fitScale = Math.min(w / vecW, h / vecH);
        const fitW = vecW * fitScale;
        const fitH = vecH * fitScale;
        const cover = Math.max(w / fitW, h / fitH);
        onCoverZoomChangeRef.current?.(Math.min(MAX_ZOOM, Number(cover.toFixed(2))));
      };
      update();
      const ro = new ResizeObserver(update);
      ro.observe(scroller);
      return () => ro.disconnect();
    }, [vecW, vecH]);

    const stageMetrics = useMemo(() => {
      const vw = viewportSize.w || 800;
      const vh = viewportSize.h || 500;
      const fitScale = Math.min(vw / vecW, vh / vecH);
      const fitW = vecW * fitScale;
      const fitH = vecH * fitScale;
      const coverZoom = Math.min(MAX_ZOOM, Math.max(vw / fitW, vh / fitH));
      return {
        stageW: Math.round(fitW * zoom),
        stageH: Math.round(fitH * zoom),
        coverZoom,
      };
    }, [viewportSize, zoom, vecW, vecH]);

    const zoomToPoint = useCallback((rawNext: number, fx?: number, fy?: number) => {
      const next = clampZoom(rawNext);
      const scroller = scrollContainerRef.current;
      const svgEl = svgRef.current;
      if (scroller && svgEl) {
        const sRect = scroller.getBoundingClientRect();
        const cRect = svgEl.getBoundingClientRect();
        const focusX = fx ?? sRect.width / 2;
        const focusY = fy ?? sRect.height / 2;
        const nx = cRect.width > 0 ? Math.max(0, Math.min(1, (sRect.left + focusX - cRect.left) / cRect.width)) : 0.5;
        const ny = cRect.height > 0 ? Math.max(0, Math.min(1, (sRect.top + focusY - cRect.top) / cRect.height)) : 0.5;
        anchorRef.current = { nx, ny, fx: focusX, fy: focusY };
      }
      onZoomChangeRef.current(next);
    }, []);

    useLayoutEffect(() => {
      const scroller = scrollContainerRef.current;
      const svgEl = svgRef.current;
      const anchor = anchorRef.current;
      if (!scroller || !svgEl || !anchor) return;
      anchorRef.current = null;
      const sRect = scroller.getBoundingClientRect();
      const cRect = svgEl.getBoundingClientRect();
      const desiredLeft = scroller.scrollLeft + (cRect.left - sRect.left) + anchor.nx * cRect.width - anchor.fx;
      const desiredTop = scroller.scrollTop + (cRect.top - sRect.top) + anchor.ny * cRect.height - anchor.fy;
      scroller.scrollLeft = Math.max(0, desiredLeft);
      scroller.scrollTop = Math.max(0, desiredTop);
    }, [stageMetrics.stageW, stageMetrics.stageH]);

    // Smooth wheel zoom anchored directly at cursor
    useEffect(() => {
      const scroller = scrollContainerRef.current;
      if (!scroller) return;
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        const rect = scroller.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
        zoomToPoint(zoomRef.current * factor, e.clientX - rect.left, e.clientY - rect.top);
      };
      scroller.addEventListener('wheel', onWheel, { passive: false });
      return () => scroller.removeEventListener('wheel', onWheel);
    }, [zoomToPoint]);

    // Lossless SVG → PNG export at exact 4K (3840x2160) or 8K (7680x4320) resolution
    const rasterizeSvgToCanvas = useCallback(
      (w: number, h: number, cb: (canvas: HTMLCanvasElement | null) => void) => {
        const svgString = renderVectorSceneToSvgString(vectorScene, completedSet, isAllComplete);
        const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          const out = document.createElement('canvas');
          out.width = w;
          out.height = h;
          const ctx = out.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(url);
            cb(null);
            return;
          }
          ctx.fillStyle = '#FAF6EE';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          cb(out);
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          cb(null);
        };
        img.src = url;
      },
      [vectorScene, completedSet, isAllComplete]
    );

    useImperativeHandle(ref, () => ({
      exportPng(title: string, tier: '4k' | '8k' = '4k') {
        const aspect = vecH / vecW;
        const targetW = tier === '8k' ? 7680 : 3840;
        const targetH = Math.round(targetW * aspect);
        const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        rasterizeSvgToCanvas(targetW, targetH, (out) => {
          if (!out) return;
          out.toBlob((blob) => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${slug}-${tier}.png`;
            a.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 4000);
          }, 'image/png');
        });
      },
      getSnapshotDataUrl() {
        try {
          const svgStr = renderVectorSceneToSvgString(vectorScene, completedSet, isAllComplete);
          return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
        } catch {
          return null;
        }
      },
      getHighResArtworkDataUrl() {
        try {
          const svgStr = renderVectorSceneToSvgString(vectorScene, completedSet, isAllComplete);
          return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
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
        zoomToPoint(stageMetrics.coverZoom);
      },
      setZoomLevel(nextZoom: number) {
        zoomToPoint(nextZoom);
      },
    }));

    const tryDoubleTapZoom = (clientX: number, clientY: number) => {
      const now = Date.now();
      const prev = lastTapRef.current;
      if (prev && now - prev.time < 280 && Math.hypot(clientX - prev.x, clientY - prev.y) < 28) {
        lastTapRef.current = null;
        const scroller = scrollContainerRef.current;
        if (scroller) {
          const rect = scroller.getBoundingClientRect();
          zoomToPoint(zoomRef.current > 1.35 ? 1 : 3.5, clientX - rect.left, clientY - rect.top);
          triggerHaptic(10);
        }
        return true;
      }
      lastTapRef.current = { time: now, x: clientX, y: clientY };
      return false;
    };

    const handleShapeTap = (shapeId: number, clientX: number, clientY: number) => {
      if (showColorGuide) return;
      const region = discoveredRegions[shapeId];
      if (!region) return;
      const isDone = sampleFilled || completedSet.has(region.id);

      if (activeTool === 'eraser') {
        if (!sampleFilled && isDone) {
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
        const svgEl = svgRef.current;
        if (svgEl) {
          const rect = svgEl.getBoundingClientRect();
          setRipple({
            id: Date.now(),
            xPct: ((clientX - rect.left) / rect.width) * 100,
            yPct: ((clientY - rect.top) / rect.height) * 100,
          });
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

    const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
      const scroller = scrollContainerRef.current;
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        pinchRef.current = {
          startDist: Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
          startZoom: zoomRef.current,
        };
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

    const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (activePointersRef.current.size === 2 && pinchRef.current && scrollContainerRef.current) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const rect = scrollContainerRef.current.getBoundingClientRect();
        zoomToPoint(
          pinchRef.current.startZoom * (dist / pinchRef.current.startDist),
          (pts[0].x + pts[1].x) / 2 - rect.left,
          (pts[0].y + pts[1].y) / 2 - rect.top
        );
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

    const findBestShapeAtPoint = (clientX: number, clientY: number): number | null => {
      const svgEl = svgRef.current;
      if (!svgEl) return null;

      const candidateIds = new Set<number>();

      // 1. Collect EVERY stacked vector path returned by elementsFromPoint at tap coordinates
      if (typeof document.elementsFromPoint === 'function') {
        const stack = document.elementsFromPoint(clientX, clientY);
        for (const el of stack) {
          const idAttr = el.getAttribute?.('data-vec-id');
          if (idAttr !== null && idAttr !== undefined) {
            const num = Number(idAttr);
            if (!Number.isNaN(num)) candidateIds.add(num);
          }
        }
      }

      // 2. Bulletproof SVG geometry scan: finds ANY unpainted region buried under opaque layers
      //    (accounts for zoom, scroll, viewBox scaling, and nested transforms via getScreenCTM().inverse())
      const hitTestPath = (el: Element): boolean => {
        const pathEl = el as SVGGeometryElement;
        if (typeof pathEl.isPointInFill !== 'function' || typeof pathEl.getScreenCTM !== 'function') {
          return false;
        }
        try {
          const ctm = pathEl.getScreenCTM();
          if (!ctm) return false;
          const pt = svgEl.createSVGPoint();
          pt.x = clientX;
          pt.y = clientY;
          const localPt = pt.matrixTransform(ctm.inverse());
          return pathEl.isPointInFill(localPt);
        } catch {
          return false;
        }
      };

      const pathNodes = svgEl.querySelectorAll('path[data-vec-id]');
      if (activeTool !== 'eraser') {
        for (let i = pathNodes.length - 1; i >= 0; i--) {
          const node = pathNodes[i];
          const id = Number(node.getAttribute('data-vec-id'));
          if (Number.isNaN(id) || candidateIds.has(id)) continue;
          const isDone = sampleFilled || completedSet.has(id);
          if (isDone) continue;
          const reg = discoveredRegions[id];
          if (!reg) continue;
          // Always test matching activeLetter buried regions, and also test unpainted regions
          if ((activeLetter && reg.letter === activeLetter) || candidateIds.size === 0) {
            if (hitTestPath(node)) candidateIds.add(id);
          }
        }
      }

      if (candidateIds.size === 0) return null;

      const list = Array.from(candidateIds)
        .map((id) => discoveredRegions[id])
        .filter((r): r is DiscoveredRegion => Boolean(r));

      if (activeTool === 'eraser') {
        // Erase topmost painted shape under the tap
        const painted = list.filter((r) => !sampleFilled && completedSet.has(r.id));
        if (painted.length === 0) return null;
        return painted.sort((a, b) => b.id - a.id)[0].id;
      }

      // Priority 1: Unpainted shape matching activeLetter (smallest area wins so details beat backdrops!)
      if (activeLetter) {
        const activeUnpainted = list.filter(
          (r) => !sampleFilled && !completedSet.has(r.id) && r.letter === activeLetter
        );
        if (activeUnpainted.length > 0) {
          activeUnpainted.sort((a, b) => a.area - b.area || b.id - a.id);
          return activeUnpainted[0].id;
        }
      }

      // Priority 2: Any unpainted shape (smallest area wins so buried details are never blocked!)
      const anyUnpainted = list.filter((r) => !sampleFilled && !completedSet.has(r.id));
      if (anyUnpainted.length > 0) {
        anyUnpainted.sort((a, b) => a.area - b.area || b.id - a.id);
        return anyUnpainted[0].id;
      }

      // Priority 3: Topmost painted shape (preserves double-tap zoom)
      return list.sort((a, b) => b.id - a.id)[0].id;
    };

    const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size < 2) pinchRef.current = null;
      const drag = dragRef.current;
      dragRef.current = null;
      if (activePointersRef.current.size === 0) setIsPanning(false);

      if (!suppressTapRef.current && drag && drag.pointerId === e.pointerId && !drag.moved) {
        const bestId = findBestShapeAtPoint(e.clientX, e.clientY);
        if (bestId !== null) {
          handleShapeTap(bestId, e.clientX, e.clientY);
        } else {
          tryDoubleTapZoom(e.clientX, e.clientY);
        }
      }
      if (activePointersRef.current.size === 0) suppressTapRef.current = false;
    };

    const handlePointerCancel = (e: React.PointerEvent<SVGSVGElement>) => {
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size < 2) pinchRef.current = null;
      dragRef.current = null;
      if (activePointersRef.current.size === 0) {
        setIsPanning(false);
        suppressTapRef.current = false;
      }
    };

    // Active dotted swatch pattern color styling
    const activeHighlightStyle = useMemo(() => {
      if (!activeLetter || showColorGuide || sampleFilled || activeTool === 'eraser') return null;
      const sw = getSwatchForLetter(effectivePalette, activeLetter);
      const [sr, sg, sb] = hexToRgbTuple(sw.hex);
      const lum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
      return {
        wash: hintActive
          ? 'rgba(255, 224, 130, 0.36)'
          : lum > 205
            ? 'rgba(110, 102, 92, 0.14)'
            : `rgba(${sr}, ${sg}, ${sb}, 0.18)`,
        dot: hintActive
          ? 'rgba(194, 77, 44, 0.8)'
          : lum > 180
            ? 'rgba(84, 76, 68, 0.65)'
            : `rgba(${sr}, ${sg}, ${sb}, 0.72)`,
        spacing: Math.max(0.5 * coordScale, ((hintActive ? 10 : 12) * coordScale) / Math.pow(zoom, 0.42)),
      };
    }, [activeLetter, showColorGuide, sampleFilled, activeTool, effectivePalette, hintActive, zoom, coordScale]);

    const cursorClass = isPanning
      ? 'cursor-grabbing'
      : activeTool === 'eraser'
        ? 'cursor-cell'
        : zoom > 1
          ? 'cursor-grab'
          : 'cursor-pointer';

    const zoomFontScale = 1 / Math.pow(zoom, 0.4);

    return (
      <div
        ref={scrollContainerRef}
        className="relative w-full h-full overflow-auto bg-[#F3ECE0] dark:bg-[#1B1915] touch-none overscroll-none"
      >
        <div className="flex min-w-full min-h-full">
          <div
            style={{ width: `${stageMetrics.stageW}px`, height: `${stageMetrics.stageH}px` }}
            className="relative m-auto shrink-0 bg-[#FAF6EE] border border-outline-variant/60 select-none overflow-hidden will-change-transform"
          >
            <svg
              ref={svgRef}
              viewBox={`0 0 ${vecW} ${vecH}`}
              preserveAspectRatio="xMidYMid meet"
              shapeRendering="geometricPrecision"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              className={`w-full h-full block select-none touch-none ${cursorClass}`}
            >
              <defs>
                {vectorScene.gradients.map((g) =>
                  g.kind === 'radial' ? (
                    <radialGradient
                      key={g.id}
                      id={g.id}
                      cx={g.cx ?? '50%'}
                      cy={g.cy ?? '50%'}
                      r={g.r ?? '50%'}
                    >
                      {g.stops.map((st, idx) => (
                        <stop
                          key={idx}
                          offset={st.offset}
                          stopColor={st.color}
                          stopOpacity={st.opacity}
                        />
                      ))}
                    </radialGradient>
                  ) : (
                    <linearGradient
                      key={g.id}
                      id={g.id}
                      x1={g.x1 ?? '0%'}
                      y1={g.y1 ?? '0%'}
                      x2={g.x2 ?? '0%'}
                      y2={g.y2 ?? '100%'}
                    >
                      {g.stops.map((st, idx) => (
                        <stop
                          key={idx}
                          offset={st.offset}
                          stopColor={st.color}
                          stopOpacity={st.opacity}
                        />
                      ))}
                    </linearGradient>
                  )
                )}

                {activeHighlightStyle && (
                  <pattern
                    id="vec-dot-highlight"
                    patternUnits="userSpaceOnUse"
                    width={activeHighlightStyle.spacing}
                    height={activeHighlightStyle.spacing}
                  >
                    <rect
                      width={activeHighlightStyle.spacing}
                      height={activeHighlightStyle.spacing}
                      fill={activeHighlightStyle.wash}
                    />
                    <circle
                      cx={activeHighlightStyle.spacing * 0.25}
                      cy={activeHighlightStyle.spacing * 0.25}
                      r={activeHighlightStyle.spacing * (hintActive ? 0.2 : 0.16)}
                      fill={activeHighlightStyle.dot}
                    />
                    <circle
                      cx={activeHighlightStyle.spacing * 0.75}
                      cy={activeHighlightStyle.spacing * 0.75}
                      r={activeHighlightStyle.spacing * (hintActive ? 0.2 : 0.16)}
                      fill={activeHighlightStyle.dot}
                    />
                  </pattern>
                )}
              </defs>

              {/* Pure parchment white background — ZERO color before painting! */}
              <rect width={vecW} height={vecH} fill="#FAF6EE" />

              {/* Layered pure infinite-resolution vector regions */}
              {vectorScene.shapes.map((sh) => {
                const painted = isAllComplete || showColorGuide || completedSet.has(sh.id);
                const isActiveTarget =
                  !painted &&
                  activeLetter !== null &&
                  sh.letter === activeLetter &&
                  activeHighlightStyle !== null;
                const fill = painted
                  ? useAuthoredColors
                    ? sh.fill
                    : getSwatchForLetter(palette, sh.letter).hex
                  : isActiveTarget
                    ? 'url(#vec-dot-highlight)'
                    : '#FAF6EE';
                const stroke = painted
                  ? sh.keepInkWhenDone
                    ? '#181410'
                    : isAllComplete || showColorGuide
                      ? 'none'
                      : useAuthoredColors
                        ? sh.swatchHex
                        : getSwatchForLetter(palette, sh.letter).hex
                  : isActiveTarget && hintActive
                    ? '#C24D2C'
                    : '#181410';
                const sw = painted
                  ? sh.keepInkWhenDone
                    ? 1.3
                    : isAllComplete || showColorGuide
                      ? 0
                      : 0.7
                  : (isActiveTarget && hintActive ? 2.1 : 1.55) * (sh.strokeScale ?? 1);

                return (
                  <path
                    key={sh.id}
                    data-vec-id={sh.id}
                    d={sh.d}
                    fill={fill}
                    fillRule={sh.fillRule ?? 'nonzero'}
                    transform={sh.transform}
                    stroke={stroke}
                    strokeWidth={sw}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                    className={isActiveTarget && hintActive ? 'hint-dot-pulse' : undefined}
                  />
                );
              })}

              {/* Crisp fine internal line details visible in B&W BEFORE painting & razor-sharp at 2000%+ zoom */}
              {vectorScene.decorations.map((dec, idx) => (
                <path
                  key={idx}
                  d={dec.d}
                  transform={dec.transform}
                  fill={dec.fill ?? 'none'}
                  stroke={dec.strokeColor ?? '#181410'}
                  strokeWidth={dec.strokeWidth ?? 1.5}
                  strokeOpacity={dec.opacity ?? 0.9}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
              ))}

              {/* Active-color X-ray overlay: reveals unpainted regions even when layered beneath other shapes */}
              {!isAllComplete &&
                !showColorGuide &&
                activeLetter !== null &&
                activeHighlightStyle !== null && (
                  <g pointerEvents="none">
                    {vectorScene.shapes.map((sh) => {
                      if (completedSet.has(sh.id) || sh.letter !== activeLetter) return null;
                      return (
                        <path
                          key={`xray-${sh.id}`}
                          d={sh.d}
                          fill="url(#vec-dot-highlight)"
                          fillOpacity={hintActive ? 0.65 : 0.36}
                          fillRule={sh.fillRule ?? 'nonzero'}
                          transform={sh.transform}
                          stroke={hintActive ? '#C24D2C' : activeHighlightStyle.dot}
                          strokeWidth={hintActive ? 2.1 : 1.15}
                          strokeDasharray={hintActive ? undefined : '4 3'}
                          strokeOpacity={hintActive ? 0.95 : 0.65}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          vectorEffect="non-scaling-stroke"
                          className={hintActive ? 'hint-dot-pulse' : undefined}
                        />
                      );
                    })}
                  </g>
                )}

              {/* Razor-sharp vector number labels (auto-decluttered when zoomed out, crisp tiny numbers revealed as you zoom in!) */}
              {guideOn &&
                !isAllComplete &&
                !showColorGuide &&
                vectorScene.shapes.map((sh) => {
                  if (completedSet.has(sh.id)) return null;
                  const isActive = activeLetter !== null && sh.letter === activeLetter;
                  // Normalize against viewBox scale so tiny (24x24) and huge (4000x3000) SVGs all show numbers crisply
                  const normLabel = sh.labelSize / coordScale;
                  if (!isActive && normLabel * zoom < 5.6) return null;
                  if (isActive && normLabel * zoom < 3.4) return null;
                  const fontSize = Math.max(
                    2.6 * coordScale,
                    sh.labelSize * zoomFontScale * (isActive ? 1.16 : 1)
                  );
                  const strokeW = Math.max(0.25 * coordScale, fontSize * 0.28);
                  const activeSwatchHex = isActive
                    ? getSwatchForLetter(effectivePalette, sh.letter).hex
                    : '#C24D2C';
                  return (
                    <g key={`lbl-${sh.id}`} pointerEvents="none">
                      {isActive && hintActive && (
                        <circle
                          cx={sh.labelX}
                          cy={sh.labelY}
                          r={Math.max(fontSize * 0.98, (6.4 * coordScale) / Math.pow(zoom, 0.38))}
                          fill="rgba(255, 248, 224, 0.95)"
                          stroke={activeSwatchHex}
                          strokeWidth={Math.max(0.25 * coordScale, (2.0 * coordScale) / Math.pow(zoom, 0.45))}
                        />
                      )}
                      <text
                        x={sh.labelX}
                        y={sh.labelY}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontFamily='"Plus Jakarta Sans", system-ui, sans-serif'
                        fontWeight={isActive ? 800 : 700}
                        fontSize={fontSize}
                        fill={isActive ? '#110E0B' : '#2B241D'}
                        stroke="#FFFFFF"
                        strokeWidth={strokeW}
                        strokeLinejoin="round"
                        paintOrder="stroke fill"
                      >
                        {letterToNumber(sh.letter)}
                      </text>
                    </g>
                  );
                })}
            </svg>

            {ripple && (
              <span
                key={ripple.id}
                style={{ left: `${ripple.xPct}%`, top: `${ripple.yPct}%` }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full border-2 border-primary bg-primary/15 animate-ping"
              />
            )}
          </div>
        </div>
      </div>
    );
  }
);

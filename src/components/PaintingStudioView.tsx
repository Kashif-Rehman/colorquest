import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LetterCode,
  PaintTool,
  PaletteDef,
  SceneDef,
  SceneId,
  StudioPreferences,
} from '../types';
import { PALETTES, getSwatchForLetter, letterToNumber } from '../data/palettes';
import {
  ADVENTURE_CHAPTER_IDS,
  MAP_DESIGN_IDS,
  getAllScenes,
  getSceneById,
  sortScenesByDifficulty,
} from '../data/scenes';
import { DiscoveredRegion } from '../utils/segmentScene';
import { playBrushChime, playCompletionFanfare, playMismatchTap } from '../utils/sound';
import { CompletionAwardModal } from './CompletionAwardModal';
import { Icon } from './Icon';
import {
  IllustratedCanvas,
  IllustratedCanvasHandle,
  MAX_ZOOM,
  MIN_ZOOM,
} from './IllustratedCanvas';
import { PureVectorCanvas } from './PureVectorCanvas';
import { getPureVectorScene } from '../data/vectorScenes';

interface PaintingStudioViewProps {
  scene: SceneDef;
  completedIds: number[];
  sampleFilled: boolean;
  palette: PaletteDef;
  preferences: StudioPreferences;
  onSelectScene: (id: SceneId) => void;
  onSelectPalette: (id: PaletteDef['id']) => void;
  onBack: () => void;
  onOpenHelp?: () => void;
  onUpdateProgress: (
    sceneId: SceneId,
    patch: {
      completedRegionIds: number[];
      totalRegions: number;
      fills: Record<string, string>;
      sampleFilled: boolean;
      brushDataUrl?: string;
    },
    markComplete?: boolean
  ) => void;
}

const DIFFICULTY_STYLES: Record<NonNullable<SceneDef['difficulty']>, string> = {
  Easy: 'bg-secondary-container text-on-secondary-container border-secondary/30',
  Medium: 'bg-surface-high text-ink border-outline-variant',
  Challenging: 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]/40 dark:bg-[#453208] dark:text-[#FCD34D]',
  Hard: 'bg-[#FFEDD5] text-[#9A3412] border-[#EA580C]/40 dark:bg-[#4A1D08] dark:text-[#FDBA74]',
  Master: 'bg-primary text-on-primary border-primary',
};

export function PaintingStudioView({
  scene,
  completedIds,
  sampleFilled,
  palette,
  preferences,
  onSelectScene,
  onSelectPalette,
  onBack,
  onOpenHelp,
  onUpdateProgress,
}: PaintingStudioViewProps) {
  const [regions, setRegions] = useState<DiscoveredRegion[]>([]);
  const [activeTool, setActiveTool] = useState<PaintTool>('bucket');
  const [activeLetter, setActiveLetter] = useState<LetterCode | null>('A');
  const [showColorGuide, setShowColorGuide] = useState<boolean>(false);
  const [showPaletteMenu, setShowPaletteMenu] = useState<boolean>(false);
  const [showExportMenu, setShowExportMenu] = useState<boolean>(false);
  const [hintActive, setHintActive] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [coverZoom, setCoverZoom] = useState<number>(1);
  const [quietNote, setQuietNote] = useState<string | null>(null);
  const [showCompleteBanner, setShowCompleteBanner] = useState<boolean>(false);
  const [awardArtworkUrl, setAwardArtworkUrl] = useState<string | null>(null);
  const vectorScene = useMemo(
    () => getPureVectorScene(scene.vectorSceneId),
    [scene.vectorSceneId]
  );
  const hasNativeColors = Boolean(scene.previewImage || vectorScene);
  const [usePhotoColors, setUsePhotoColors] = useState<boolean>(() => hasNativeColors);
  const [effectivePalette, setEffectivePalette] = useState<PaletteDef>(
    () => vectorScene?.palette ?? palette
  );

  const displayPalette = vectorScene
    ? usePhotoColors
      ? vectorScene.palette
      : palette
    : usePhotoColors && scene.previewImage
      ? effectivePalette
      : palette;

  const canvasHandleRef = useRef<IllustratedCanvasHandle | null>(null);
  const dockScrollRef = useRef<HTMLDivElement | null>(null);
  const [dockPage, setDockPage] = useState(1);
  const [dockTotalPages, setDockTotalPages] = useState(1);
  const noteTimerRef = useRef<number | null>(null);
  const awardTimerRef = useRef<number | null>(null);

  const advIdx = ADVENTURE_CHAPTER_IDS.indexOf(scene.id);
  const stageIdx = MAP_DESIGN_IDS.indexOf(scene.id);
  const nextStageScene = (() => {
    if (scene.category === 'daily') {
      return null;
    }
    if (advIdx >= 0 && advIdx < ADVENTURE_CHAPTER_IDS.length - 1) {
      return getSceneById(ADVENTURE_CHAPTER_IDS[advIdx + 1]);
    }
    if (stageIdx >= 0 && stageIdx < MAP_DESIGN_IDS.length - 1) {
      return getSceneById(MAP_DESIGN_IDS[stageIdx + 1]);
    }
    const sameCat = sortScenesByDifficulty(
      getAllScenes().filter((s) => s.category === scene.category)
    );
    const catIdx = sameCat.findIndex((s) => s.id === scene.id);
    if (catIdx >= 0 && catIdx < sameCat.length - 1) {
      return sameCat[catIdx + 1];
    }
    return null;
  })();

  const colorGuideUrl = scene.previewImage ?? (vectorScene ? vectorScene.id : null);

  const validCompletedIds = useMemo(() => {
    if (regions.length === 0) return [];
    const seen = new Set<number>();
    const out: number[] = [];
    for (const id of completedIds) {
      if (id >= 0 && id < regions.length && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out;
  }, [completedIds, regions.length]);

  const completedSet = useMemo(() => new Set(validCompletedIds), [validCompletedIds]);

  const { remainingByLetter, usedLetters } = useMemo(() => {
    const rem: Partial<Record<LetterCode, number>> = {};
    const used = new Set<LetterCode>();
    for (const r of regions) {
      used.add(r.letter);
      if (!sampleFilled && !completedSet.has(r.id)) {
        rem[r.letter] = (rem[r.letter] ?? 0) + 1;
      }
    }
    return { remainingByLetter: rem, usedLetters: used };
  }, [regions, completedSet, sampleFilled]);

  // Only show swatches actually present in this scene; vanish each color once fully used
  const visibleSwatches = useMemo(
    () =>
      displayPalette.swatches.filter(
        (s) => usedLetters.has(s.letter) && (remainingByLetter[s.letter] ?? 0) > 0
      ),
    [displayPalette.swatches, usedLetters, remainingByLetter]
  );

  const totalCount = regions.length;
  const paintedCount = sampleFilled ? totalCount : validCompletedIds.length;
  const isAllComplete = totalCount > 0 && paintedCount >= totalCount;

  useEffect(() => {
    setUsePhotoColors(Boolean(scene.previewImage || vectorScene));
    if (vectorScene) {
      setEffectivePalette(vectorScene.palette);
    } else {
      setEffectivePalette(palette);
    }
  }, [scene.id, scene.previewImage, vectorScene, palette]);

  useEffect(() => {
    if (!vectorScene) {
      setRegions([]);
    }
    setShowColorGuide(false);
    setShowPaletteMenu(false);
    setShowExportMenu(false);
    setHintActive(false);
    setZoom(1);
    setQuietNote(null);
    setShowCompleteBanner(false);
    setAwardArtworkUrl(null);
    if (awardTimerRef.current) {
      window.clearTimeout(awardTimerRef.current);
      awardTimerRef.current = null;
    }
    setActiveTool('bucket');
  }, [scene.id, palette.id, usePhotoColors, vectorScene]);

  useEffect(() => {
    return () => {
      if (awardTimerRef.current) window.clearTimeout(awardTimerRef.current);
    };
  }, []);

  // Keep bottom swatch dock page indicator (e.g. 1 / 9) in sync across scroll, resize & shade changes
  useEffect(() => {
    const el = dockScrollRef.current;
    if (!el) {
      setDockPage(1);
      setDockTotalPages(1);
      return;
    }

    const syncDockPage = () => {
      const vw = el.clientWidth;
      const sw = el.scrollWidth;
      if (vw <= 0 || sw <= vw + 8) {
        setDockPage(1);
        setDockTotalPages(1);
        return;
      }
      const total = Math.max(1, Math.ceil(sw / vw));
      const maxScroll = Math.max(1, sw - vw);
      const ratio = el.scrollLeft / maxScroll;
      const current = Math.min(total, Math.max(1, Math.round(ratio * (total - 1)) + 1));
      setDockTotalPages(total);
      setDockPage(current);
    };

    syncDockPage();
    el.addEventListener('scroll', syncDockPage, { passive: true });
    const ro = new ResizeObserver(syncDockPage);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', syncDockPage);
      ro.disconnect();
    };
  }, [visibleSwatches.length, isAllComplete]);

  // Smoothly scroll the selected swatch into view whenever activeLetter changes
  useEffect(() => {
    if (!activeLetter || !dockScrollRef.current) return;
    const container = dockScrollRef.current;
    const target = container.querySelector<HTMLButtonElement>(
      `[data-swatch-letter="${CSS.escape(activeLetter)}"]`
    );
    if (!target) return;
    const cRect = container.getBoundingClientRect();
    const tRect = target.getBoundingClientRect();
    if (tRect.left < cRect.left + 8 || tRect.right > cRect.right - 8) {
      const offset = target.offsetLeft - container.clientWidth / 2 + target.offsetWidth / 2;
      container.scrollTo({ left: Math.max(0, offset), behavior: 'smooth' });
    }
  }, [activeLetter, visibleSwatches.length]);

  const scrollDockPage = (dir: -1 | 1) => {
    const el = dockScrollRef.current;
    if (!el) return;
    const step = Math.max(160, Math.floor(el.clientWidth * 0.85));
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const next = Math.max(0, Math.min(maxScroll, el.scrollLeft + dir * step));
    el.scrollTo({ left: next, behavior: 'smooth' });
  };

  // Keyboard shortcuts inside the studio (+ / - / 0 / H / R / E / F / D / Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        canvasHandleRef.current?.zoomIn();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        canvasHandleRef.current?.zoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        canvasHandleRef.current?.resetZoom();
      } else if (key === 'h') {
        e.preventDefault();
        if (!activeLetter) {
          flashQuietNote('Select a color first');
        } else {
          setHintActive((v) => !v);
        }
      } else if (key === 'r' && colorGuideUrl) {
        e.preventDefault();
        setShowColorGuide((v) => !v);
      } else if (key === 'e') {
        e.preventDefault();
        setActiveTool('eraser');
        flashQuietNote('Eraser tool');
      } else if (key === 'f') {
        e.preventDefault();
        setActiveTool('bucket');
        flashQuietNote('Fill tool');
      } else if (e.key === 'Escape') {
        setShowPaletteMenu(false);
        setShowExportMenu(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // When a scene finishes loading its segmented regions, store its exact photo palette & pick first swatch
  const handleRegionsReady = (discovered: DiscoveredRegion[], activePal: PaletteDef) => {
    setRegions(discovered);
    setEffectivePalette(activePal);
    const doneSet = new Set(completedIds.filter((id) => id >= 0 && id < discovered.length));
    const firstRemaining = activePal.swatches.find((s) =>
      discovered.some((r) => r.letter === s.letter && !doneSet.has(r.id))
    );
    setActiveLetter(firstRemaining?.letter ?? null);
  };

  const flashQuietNote = (msg: string) => {
    setQuietNote(msg);
    if (noteTimerRef.current) window.clearTimeout(noteTimerRef.current);
    noteTimerRef.current = window.setTimeout(() => setQuietNote(null), 1500);
  };

  const buildFillsSummary = (ids: number[], allRegions: DiscoveredRegion[]) => {
    const idSet = new Set(ids);
    const summary: Record<string, string> = {};
    // Map representative fills cleanly for badge / portfolio compatibility
    allRegions.forEach((r) => {
      if (idSet.has(r.id)) {
        summary[`seg-${r.id}`] = getSwatchForLetter(displayPalette, r.letter).hex;
      }
    });
    return summary;
  };

  const handleToggleRegion = (region: DiscoveredRegion, mode: 'fill' | 'erase') => {
    if (mode === 'fill' && !activeLetter) {
      flashQuietNote('Select a color below');
      return;
    }

    const nextIds =
      mode === 'fill'
        ? completedSet.has(region.id)
          ? validCompletedIds
          : [...validCompletedIds, region.id]
        : validCompletedIds.filter((id) => id !== region.id);

    const nextDone = totalCount > 0 && nextIds.length >= totalCount;
    const nextDoneSet = new Set(nextIds);

    onUpdateProgress(
      scene.id,
      {
        completedRegionIds: nextIds,
        totalRegions: totalCount,
        fills: buildFillsSummary(nextIds, regions),
        sampleFilled: false,
      },
      nextDone
    );

    if (mode === 'fill') {
      const leftForThisLetter = regions.filter(
        (r) => r.letter === region.letter && !nextDoneSet.has(r.id)
      ).length;

      if (leftForThisLetter === 0 && !nextDone) {
        setActiveLetter(null);
        setHintActive(false);
        flashQuietNote(`${letterToNumber(region.letter)} finished — pick your next color`);
      }

      if (preferences.gentleBrushSound) {
        const idx = displayPalette.swatches.findIndex((s) => s.letter === region.letter);
        if (nextDone) playCompletionFanfare();
        else playBrushChime(idx);
      }

      if (nextDone) {
        setActiveLetter(null);
        setHintActive(false);
        if (awardTimerRef.current) window.clearTimeout(awardTimerRef.current);
        // Let the final zero-gap full-canvas fill render cleanly before popping up the award modal
        awardTimerRef.current = window.setTimeout(() => {
          const hiRes =
            canvasHandleRef.current?.getHighResArtworkDataUrl() ??
            canvasHandleRef.current?.getSnapshotDataUrl() ??
            scene.previewImage ??
            null;
          setAwardArtworkUrl(hiRes);
          setShowCompleteBanner(true);
        }, 420);
      }
    } else {
      setShowCompleteBanner(false);
    }
  };

  const handleMismatch = (neededLetter: LetterCode) => {
    flashQuietNote(
      activeLetter
        ? `Needs ${letterToNumber(neededLetter)}`
        : `Pick ${letterToNumber(neededLetter)} below`
    );
    if (preferences.gentleBrushSound) playMismatchTap();
  };

  const handleClear = () => {
    setShowCompleteBanner(false);
    setShowColorGuide(false);
    setHintActive(false);
    onUpdateProgress(scene.id, {
      completedRegionIds: [],
      totalRegions: totalCount,
      fills: {},
      sampleFilled: false,
      brushDataUrl: undefined,
    });
    const first = displayPalette.swatches.find((s) => usedLetters.has(s.letter));
    setActiveLetter(first?.letter ?? null);
  };

  const handleSave = () => {
    const snapshot = canvasHandleRef.current?.getSnapshotDataUrl() ?? undefined;
    onUpdateProgress(scene.id, {
      completedRegionIds: validCompletedIds,
      totalRegions: totalCount,
      fills: buildFillsSummary(validCompletedIds, regions),
      sampleFilled,
      brushDataUrl: snapshot,
    });
    flashQuietNote('Saved');
  };

  const handleExport = (tier: '4k' | '8k') => {
    setShowExportMenu(false);
    canvasHandleRef.current?.exportPng(scene.title, tier);
    flashQuietNote(tier === '8k' ? 'Exporting 8K PNG…' : 'Exporting 4K PNG…');
  };

  const handleBack = () => {
    if (paintedCount > 0 || sampleFilled) {
      const snapshot = canvasHandleRef.current?.getSnapshotDataUrl() ?? undefined;
      if (snapshot) {
        onUpdateProgress(scene.id, {
          completedRegionIds: validCompletedIds,
          totalRegions: totalCount,
          fills: buildFillsSummary(validCompletedIds, regions),
          sampleFilled,
          brushDataUrl: snapshot,
        });
      }
    }
    onBack();
  };

  const openAwardPopup = () => {
    const hiRes =
      canvasHandleRef.current?.getHighResArtworkDataUrl() ??
      canvasHandleRef.current?.getSnapshotDataUrl() ??
      scene.previewImage ??
      null;
    setAwardArtworkUrl(hiRes);
    setShowCompleteBanner(true);
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-bg text-ink overflow-hidden">
      {/* Slim Focused Top Bar — padded cleanly below phone status bar / notch */}
      <header className="relative z-50 shrink-0 pt-[max(env(safe-area-inset-top),0.375rem)] pb-2 px-3 sm:px-4 md:px-5 flex items-center justify-between gap-2 bg-surface-lowest/95 backdrop-blur-sm border-b border-outline-variant">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Back"
            className="inline-flex items-center gap-1 h-10 px-3 rounded-full bg-surface-low text-ink border border-outline-variant text-[13px] font-semibold hover:bg-surface active:scale-95 transition-all shrink-0"
          >
            <Icon name="arrow_back" className="text-[19px]" />
            <span className="hidden sm:inline">Back</span>
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center gap-0 sm:gap-2 min-w-0">
            <h1 className="font-headline text-[16px] md:text-[18px] font-semibold text-ink truncate leading-tight">
              {scene.title}
            </h1>
            <span className="sm:hidden font-mono text-[11px] font-medium text-ink-muted tabular-nums leading-tight">
              {paintedCount} / {totalCount || '…'} painted
            </span>
            {scene.stage && scene.difficulty && (
              <span
                className={`hidden md:inline-flex shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${DIFFICULTY_STYLES[scene.difficulty]}`}
              >
                Stage {scene.stage} · {scene.difficulty}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setShowPaletteMenu((v) => !v)}
              title={`Color scheme: ${displayPalette.name}`}
              aria-label="Change color scheme"
              aria-expanded={showPaletteMenu}
              className={`inline-flex items-center gap-1 h-9 px-2.5 rounded-full border transition-colors ${
                showPaletteMenu
                  ? 'bg-surface border-primary'
                  : 'bg-surface-lowest border-outline-variant hover:bg-surface'
              }`}
            >
              <span className="flex items-center -space-x-1">
                {displayPalette.previewHexes.slice(0, 3).map((hex) => (
                  <span
                    key={hex}
                    className="w-3.5 h-3.5 rounded-full border border-surface-lowest"
                    style={{ backgroundColor: hex }}
                    aria-hidden="true"
                  />
                ))}
              </span>
              <Icon name="palette" className="text-[16px] text-ink-muted hidden sm:inline" />
            </button>

            {showPaletteMenu && (
              <>
                <button
                  type="button"
                  aria-label="Close color scheme menu"
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setShowPaletteMenu(false)}
                />
                <div className="absolute right-0 mt-2 w-64 max-h-[70vh] overflow-y-auto z-50 bg-surface-lowest border border-outline-variant rounded-[16px] p-2 studio-shadow flex flex-col gap-1">
                <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                  Color Schemes
                </div>
                {hasNativeColors && (
                  <button
                    type="button"
                    onClick={() => {
                      setUsePhotoColors(true);
                      setShowPaletteMenu(false);
                      flashQuietNote(vectorScene ? 'Original Vector Colors' : 'Original Photo Colors');
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] text-left transition-colors ${
                      usePhotoColors
                        ? 'bg-secondary-container/70 border border-secondary/40'
                        : 'hover:bg-surface-low border border-transparent'
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="text-[12px] font-semibold text-ink truncate">
                        {vectorScene ? 'Original Vector Colors' : 'Original Photo Colors'}
                      </span>
                      <span className="text-[10px] font-medium text-secondary">
                        {effectivePalette.swatches.length} exact shades
                      </span>
                    </div>
                    <span className="flex items-center gap-0.5 shrink-0">
                      {effectivePalette.previewHexes.slice(0, 4).map((hex) => (
                        <span
                          key={hex}
                          className="w-3.5 h-3.5 rounded-full border border-outline-variant/60"
                          style={{ backgroundColor: hex }}
                          aria-hidden="true"
                        />
                      ))}
                    </span>
                  </button>
                )}
                {PALETTES.map((p) => {
                  const isActive = !usePhotoColors && p.id === palette.id;
                  const isRecommended = scene.preferredPalette === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setUsePhotoColors(false);
                        onSelectPalette(p.id);
                        setShowPaletteMenu(false);
                        flashQuietNote(p.name);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] text-left transition-colors ${
                        isActive
                          ? 'bg-surface border border-primary/40'
                          : 'hover:bg-surface-low border border-transparent'
                      }`}
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="text-[12px] font-semibold text-ink truncate">
                          {p.name}
                        </span>
                        {isRecommended && (
                          <span className="text-[10px] font-medium text-secondary">
                            Best match
                          </span>
                        )}
                      </div>
                      <span className="flex items-center gap-0.5 shrink-0">
                        {p.previewHexes.map((hex) => (
                          <span
                            key={hex}
                            className="w-3.5 h-3.5 rounded-full border border-outline-variant/60"
                            style={{ backgroundColor: hex }}
                            aria-hidden="true"
                          />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
              </>
            )}
          </div>

          <span className="hidden sm:inline-flex items-center px-3 h-9 rounded-full bg-surface-low border border-outline-variant font-mono text-[12px] font-semibold text-ink tabular-nums whitespace-nowrap">
            {paintedCount} / {totalCount || '…'}
          </span>

          <button
            type="button"
            onClick={() => {
              if (!activeLetter) {
                flashQuietNote('Select a color first');
                return;
              }
              setHintActive((v) => !v);
            }}
            title="Highlight remaining areas for selected number"
            aria-label="Hint"
            aria-pressed={hintActive}
            className={`hidden sm:flex w-9 h-9 rounded-full items-center justify-center border transition-colors ${
              hintActive
                ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]'
                : 'bg-surface-lowest text-ink border-outline-variant hover:bg-surface'
            }`}
          >
            <Icon name="lightbulb" className="text-[18px]" />
          </button>

          {colorGuideUrl && (
            <button
              type="button"
              onClick={() => setShowColorGuide((v) => !v)}
              title="Color Reference"
              aria-label="Toggle color reference"
              aria-pressed={showColorGuide}
              className={`hidden sm:flex w-9 h-9 rounded-full items-center justify-center border transition-colors ${
                showColorGuide
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-lowest text-ink border-outline-variant hover:bg-surface'
              }`}
            >
              <Icon name={showColorGuide ? 'visibility' : 'visibility_off'} className="text-[18px]" />
            </button>
          )}

          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => {
                setShowPaletteMenu(false);
                setShowExportMenu((v) => !v);
              }}
              title="Download 4K or 8K PNG"
              aria-label="Download 4K or 8K PNG"
              aria-expanded={showExportMenu}
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors ${
                showExportMenu
                  ? 'bg-surface border-primary text-ink'
                  : 'bg-surface-lowest text-ink border-outline-variant hover:bg-surface'
              }`}
            >
              <Icon name="download" className="text-[18px]" />
            </button>
            {showExportMenu && (
              <>
                <button
                  type="button"
                  aria-label="Close download menu"
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setShowExportMenu(false)}
                />
                <div className="absolute right-0 mt-2 w-56 z-50 bg-surface-lowest border border-outline-variant rounded-[16px] p-2 studio-shadow flex flex-col gap-1">
                  <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                    Export Resolution
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExport('4k')}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-[10px] hover:bg-surface-low text-left transition-colors"
                  >
                    <span className="text-[13px] font-semibold text-ink">4K UHD PNG</span>
                    <span className="font-mono text-[11px] text-secondary">3840×2160</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('8k')}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-[10px] hover:bg-surface-low text-left transition-colors"
                  >
                    <span className="text-[13px] font-semibold text-ink">8K Ultra PNG</span>
                    <span className="font-mono text-[11px] text-primary">7680×4320</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleClear}
            title="Reset map"
            aria-label="Reset map"
            className="hidden sm:flex w-9 h-9 rounded-full items-center justify-center bg-surface-lowest text-ink border border-outline-variant hover:bg-surface transition-colors"
          >
            <Icon name="refresh" className="text-[18px]" />
          </button>

          {onOpenHelp && (
            <button
              type="button"
              onClick={onOpenHelp}
              title="Studio guide & shortcuts"
              aria-label="Studio guide and shortcuts"
              className="hidden sm:flex w-9 h-9 rounded-full items-center justify-center bg-surface-lowest text-ink border border-outline-variant hover:bg-surface transition-colors"
            >
              <Icon name="help" className="text-[18px]" />
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1 h-10 sm:h-9 px-3.5 rounded-full bg-primary text-on-primary text-[13px] font-semibold hover:bg-primary-container active:scale-95 transition-all"
          >
            <Icon name="check" className="text-[17px]" />
            <span>Save</span>
          </button>
        </div>
      </header>

      {/* Full-Bleed Sharp Square Map Stage (covers entire screen when zoomed in) */}
      <main className="relative flex-1 min-h-0 w-full overflow-hidden p-0">
        {vectorScene ? (
          <PureVectorCanvas
            ref={canvasHandleRef}
            vectorScene={vectorScene}
            palette={palette}
            useAuthoredColors={usePhotoColors}
            completedIds={validCompletedIds}
            sampleFilled={sampleFilled}
            activeTool={activeTool}
            activeLetter={activeLetter}
            guideOn={true}
            showColorGuide={showColorGuide}
            hintActive={hintActive}
            zoom={zoom}
            onZoomChange={setZoom}
            onCoverZoomChange={setCoverZoom}
            onRegionsReady={handleRegionsReady}
            onToggleRegion={handleToggleRegion}
            onMismatch={handleMismatch}
            onHintUsed={() => setHintActive(false)}
          />
        ) : (
          <IllustratedCanvas
            ref={canvasHandleRef}
            scene={scene}
            palette={palette}
            completedIds={validCompletedIds}
            sampleFilled={sampleFilled}
            activeTool={activeTool}
            activeLetter={activeLetter}
            guideOn={true}
            showColorGuide={showColorGuide}
            hintActive={hintActive}
            zoom={zoom}
            usePhotoColors={usePhotoColors}
            onZoomChange={setZoom}
            onCoverZoomChange={setCoverZoom}
            onRegionsReady={handleRegionsReady}
            onToggleRegion={handleToggleRegion}
            onMismatch={handleMismatch}
            onHintUsed={() => setHintActive(false)}
          />
        )}

        {/* Smooth 100%–2000% zoom controls anchored to the full viewport */}
        <div className="absolute bottom-3 right-3 z-30 inline-flex items-center gap-1 px-1.5 py-1 bg-surface-lowest/95 backdrop-blur-sm border border-outline-variant rounded-full shadow-sm">
          <button
            type="button"
            onClick={() => canvasHandleRef.current?.zoomOut()}
            disabled={zoom <= MIN_ZOOM}
            title="Zoom out (-)"
            aria-label="Zoom out"
            className="w-7 h-7 rounded-full flex items-center justify-center text-ink hover:bg-surface disabled:opacity-30"
          >
            <Icon name="remove" className="text-[16px]" />
          </button>
          <input
            type="range"
            min={MIN_ZOOM}
            max={MAX_ZOOM}
            step={0.1}
            value={zoom}
            onChange={(e) => canvasHandleRef.current?.setZoomLevel(Number(e.target.value))}
            aria-label="Zoom level"
            className="hidden sm:block w-20 h-1.5 accent-primary cursor-pointer"
          />
          <button
            type="button"
            onClick={() => canvasHandleRef.current?.resetZoom()}
            title="Reset zoom to 100% (0)"
            className="px-1.5 min-w-[44px] text-[11px] font-mono font-semibold text-ink tabular-nums hover:text-primary transition-colors"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => canvasHandleRef.current?.zoomIn()}
            disabled={zoom >= MAX_ZOOM}
            title="Zoom in (+)"
            aria-label="Zoom in"
            className="w-7 h-7 rounded-full flex items-center justify-center text-ink hover:bg-surface disabled:opacity-30"
          >
            <Icon name="add" className="text-[16px]" />
          </button>
          {coverZoom > 1.05 && zoom < coverZoom - 0.05 && (
            <button
              type="button"
              onClick={() => canvasHandleRef.current?.fillScreen()}
              title="Fill whole screen"
              aria-label="Fill whole screen"
              className="px-2 h-6 rounded-full bg-secondary-container text-on-secondary-container border border-secondary/30 text-[10px] font-semibold hover:opacity-90"
            >
              Fill
            </button>
          )}
          {zoom > 1 && (
            <button
              type="button"
              onClick={() => canvasHandleRef.current?.resetZoom()}
              title="Fit entire map"
              aria-label="Fit entire map"
              className="px-2 h-6 rounded-full bg-surface-low border border-outline-variant text-[10px] font-semibold text-ink hover:bg-surface"
            >
              Fit
            </button>
          )}
        </div>

        {/* Quiet minimal floating status note */}
        {quietNote && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-full bg-inverse/90 text-on-inverse text-[12px] font-semibold shadow-sm"
          >
            {quietNote}
          </div>
        )}
      </main>

      {/* Thumb-friendly Mobile Action Bar (Hint, Guide, Colors, 4K, Reset) — easily reachable! */}
      <div className="sm:hidden shrink-0 px-2 pt-1.5 pb-0.5 flex items-center justify-center gap-1.5 bg-bg">
        <button
          type="button"
          onClick={() => {
            if (!activeLetter) {
              flashQuietNote('Select a color first');
              return;
            }
            setHintActive((v) => !v);
          }}
          aria-label="Hint"
          aria-pressed={hintActive}
          className={`flex-1 max-w-[96px] h-10 px-2.5 rounded-full flex items-center justify-center gap-1 border text-[12px] font-semibold active:scale-95 transition-all ${
            hintActive
              ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]'
              : 'bg-surface-lowest text-ink border-outline-variant'
          }`}
        >
          <Icon name="lightbulb" className="text-[18px]" />
          <span>Hint</span>
        </button>

        {colorGuideUrl && (
          <button
            type="button"
            onClick={() => setShowColorGuide((v) => !v)}
            aria-label="Toggle color reference"
            aria-pressed={showColorGuide}
            className={`h-10 w-10 shrink-0 rounded-full flex items-center justify-center border active:scale-95 transition-all ${
              showColorGuide
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-lowest text-ink border-outline-variant'
            }`}
          >
            <Icon name={showColorGuide ? 'visibility' : 'visibility_off'} className="text-[19px]" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowPaletteMenu((v) => !v)}
          aria-label="Change color scheme"
          className={`h-10 px-2.5 shrink-0 rounded-full flex items-center justify-center gap-1 border active:scale-95 transition-all ${
            showPaletteMenu
              ? 'bg-surface border-primary'
              : 'bg-surface-lowest border-outline-variant'
          }`}
        >
          <span className="flex items-center -space-x-1">
            {displayPalette.previewHexes.slice(0, 3).map((hex) => (
              <span
                key={hex}
                className="w-3.5 h-3.5 rounded-full border border-surface-lowest"
                style={{ backgroundColor: hex }}
                aria-hidden="true"
              />
            ))}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleExport('4k')}
          aria-label="Download 4K PNG"
          className="h-10 w-10 shrink-0 rounded-full flex items-center justify-center bg-surface-lowest text-ink border border-outline-variant active:scale-95 transition-all"
        >
          <Icon name="download" className="text-[19px]" />
        </button>

        <button
          type="button"
          onClick={handleClear}
          aria-label="Reset map"
          className="h-10 w-10 shrink-0 rounded-full flex items-center justify-center bg-surface-lowest text-ink border border-outline-variant active:scale-95 transition-all"
        >
          <Icon name="refresh" className="text-[19px]" />
        </button>
      </div>

      {/* Mobile Bottom Sheet for Color Schemes */}
      {showPaletteMenu && (
        <div className="sm:hidden fixed inset-0 z-50 flex items-end justify-center p-3 bg-[#14130F]/55 backdrop-blur-[2px]">
          <button
            type="button"
            aria-label="Close color scheme menu"
            className="fixed inset-0 cursor-default"
            onClick={() => setShowPaletteMenu(false)}
          />
          <div className="relative z-10 w-full max-w-md max-h-[65vh] overflow-y-auto bg-surface-lowest border border-outline-variant rounded-[20px] p-3 studio-shadow flex flex-col gap-1.5">
            <div className="flex items-center justify-between px-2 py-1">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-ink-muted">
                Color Schemes
              </span>
              <button
                type="button"
                onClick={() => setShowPaletteMenu(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:bg-surface-low"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>
            {hasNativeColors && (
              <button
                type="button"
                onClick={() => {
                  setUsePhotoColors(true);
                  setShowPaletteMenu(false);
                  flashQuietNote(vectorScene ? 'Original Vector Colors' : 'Original Photo Colors');
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[12px] text-left transition-colors ${
                  usePhotoColors
                    ? 'bg-secondary-container/70 border border-secondary/40'
                    : 'hover:bg-surface-low border border-transparent'
                }`}
              >
                <div className="flex flex-col min-w-0">
                  <span className="text-[13px] font-semibold text-ink truncate">
                    {vectorScene ? 'Original Vector Colors' : 'Original Photo Colors'}
                  </span>
                  <span className="text-[10.5px] font-medium text-secondary">
                    {effectivePalette.swatches.length} exact shades
                  </span>
                </div>
                <span className="flex items-center gap-0.5 shrink-0">
                  {effectivePalette.previewHexes.slice(0, 4).map((hex) => (
                    <span
                      key={hex}
                      className="w-4 h-4 rounded-full border border-outline-variant/60"
                      style={{ backgroundColor: hex }}
                      aria-hidden="true"
                    />
                  ))}
                </span>
              </button>
            )}
            {PALETTES.map((p) => {
              const isActive = !usePhotoColors && p.id === palette.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setUsePhotoColors(false);
                    onSelectPalette(p.id);
                    setShowPaletteMenu(false);
                    flashQuietNote(p.name);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[12px] text-left transition-colors ${
                    isActive
                      ? 'bg-surface border border-primary/40'
                      : 'hover:bg-surface-low border border-transparent'
                  }`}
                >
                  <span className="text-[13px] font-semibold text-ink truncate">{p.name}</span>
                  <span className="flex items-center gap-0.5 shrink-0">
                    {p.previewHexes.map((hex) => (
                      <span
                        key={hex}
                        className="w-4 h-4 rounded-full border border-outline-variant/60"
                        style={{ backgroundColor: hex }}
                        aria-hidden="true"
                      />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Calm Floating Scrollable Bottom Swatch Dock (supports full 1–60!) */}
      <footer className="shrink-0 w-full px-2 sm:px-4 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-1 flex items-center justify-center">
        <div className="flex items-center gap-1.5 md:gap-2 w-full max-w-[1120px] min-w-0 justify-center bg-surface-lowest border border-outline-variant rounded-[20px] px-2.5 md:px-3 py-2 studio-shadow">
          {isAllComplete ? (
            <div className="inline-flex flex-wrap items-center justify-center gap-2 px-2 py-0.5">
              <div className="inline-flex items-center gap-1.5 text-secondary font-semibold text-[13px]">
                <Icon name="emoji_events" filled className="text-[20px]" />
                <span>Complete!</span>
              </div>
              <button
                type="button"
                onClick={openAwardPopup}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-secondary-container text-on-secondary-container border border-secondary/30 text-[12px] font-semibold hover:opacity-90"
              >
                <Icon name="verified" className="text-[15px]" />
                <span>View Award</span>
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="px-3 py-1.5 rounded-full bg-surface-low text-ink border border-outline-variant text-[12px] font-semibold hover:bg-surface"
              >
                Repaint
              </button>
              {nextStageScene && (
                <button
                  type="button"
                  onClick={() => onSelectScene(nextStageScene.id)}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-primary text-on-primary text-[12px] font-semibold hover:bg-primary-container"
                >
                  <span>
                    {nextStageScene.chapterNumber
                      ? `Ch. ${nextStageScene.chapterNumber}`
                      : MAP_DESIGN_IDS.includes(nextStageScene.id)
                      ? `Stage ${MAP_DESIGN_IDS.indexOf(nextStageScene.id) + 1}`
                      : 'Next'}
                  </span>
                  <Icon name="arrow_forward" className="text-[15px]" />
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="shrink-0 flex items-center gap-1 pr-2 border-r border-outline-variant">
                <button
                  type="button"
                  onClick={() => setActiveTool('bucket')}
                  title="Fill"
                  aria-label="Fill tool"
                  aria-pressed={activeTool === 'bucket'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                    activeTool === 'bucket'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-low text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon name="format_color_fill" className="text-[18px]" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTool('eraser')}
                  title="Eraser"
                  aria-label="Eraser tool"
                  aria-pressed={activeTool === 'eraser'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                    activeTool === 'eraser'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-low text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon name="ink_eraser" className="text-[18px]" />
                </button>
              </div>

              {dockTotalPages > 1 && (
                <button
                  type="button"
                  onClick={() => scrollDockPage(-1)}
                  disabled={dockPage <= 1}
                  aria-label="Previous colors page"
                  className="shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center bg-surface-low border border-outline-variant/70 text-ink hover:bg-surface disabled:opacity-30 transition-colors"
                >
                  <Icon name="chevron_left" className="text-[18px]" />
                </button>
              )}

              <div
                ref={dockScrollRef}
                role="radiogroup"
                aria-label="Remaining numbered color swatches"
                className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto no-scrollbar px-1.5 py-2 scroll-smooth"
              >
                {visibleSwatches.map((swatch) => {
                  const isSelected = swatch.letter === activeLetter;
                  const isDuoSwatch = Boolean(swatch.secondaryHex);
                  const left = remainingByLetter[swatch.letter] ?? 0;
                  const numLabel = letterToNumber(swatch.letter);
                  return (
                    <button
                      key={swatch.letter}
                      data-swatch-letter={swatch.letter}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      aria-label={`${numLabel} - ${swatch.name}${isDuoSwatch ? ' (Duo color)' : ''} (${left} remaining)`}
                      title={`${numLabel} · ${swatch.name}${isDuoSwatch ? ' (2-color duo)' : ''} (${left} left)`}
                      onClick={() => {
                        setActiveLetter(swatch.letter);
                        setHintActive(false);
                        if (activeTool === 'eraser') setActiveTool('bucket');
                      }}
                      style={
                        isDuoSwatch
                          ? {
                              backgroundImage: `linear-gradient(135deg, ${swatch.hex} 0%, ${swatch.hex} 48%, ${swatch.secondaryHex} 52%, ${swatch.secondaryHex} 100%)`,
                            }
                          : {
                              backgroundColor: swatch.hex,
                              color: swatch.darkText ? '#1C1C17' : '#FFFFFF',
                            }
                      }
                      className={`shrink-0 relative w-9 h-9 md:w-10 md:h-10 rounded-full border-2 font-headline font-semibold flex items-center justify-center transition-all duration-150 ${
                        numLabel.length >= 3
                          ? 'text-[10.5px] md:text-[11px]'
                          : 'text-[13px] md:text-[14px]'
                      } ${
                        isSelected
                          ? 'border-ink scale-110 ring-2 ring-primary ring-offset-2 ring-offset-surface-lowest'
                          : 'border-outline-variant hover:scale-105'
                      }`}
                    >
                      {isDuoSwatch ? (
                        <span className="px-1 py-0.5 rounded-full bg-[#1C1915]/75 text-white text-[10px] font-bold leading-none tabular-nums shadow-xs">
                          {numLabel}
                        </span>
                      ) : (
                        numLabel
                      )}
                      <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-surface-lowest text-ink border border-outline-variant font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {left}
                      </span>
                    </button>
                  );
                })}
              </div>

              {dockTotalPages > 1 && (
                <div className="shrink-0 flex items-center gap-1">
                  <span className="font-mono text-[10px] sm:text-[10.5px] font-semibold text-ink-muted tabular-nums px-0.5 sm:px-1 whitespace-nowrap">
                    {dockPage}/{dockTotalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => scrollDockPage(1)}
                    disabled={dockPage >= dockTotalPages}
                    aria-label="Next colors page"
                    className="shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center bg-surface-low border border-outline-variant/70 text-ink hover:bg-surface disabled:opacity-30 transition-colors"
                  >
                    <Icon name="chevron_right" className="text-[18px]" />
                  </button>
                </div>
              )}

              {!activeLetter && visibleSwatches.length > 0 && dockTotalPages <= 1 && (
                <span className="shrink-0 hidden md:inline text-[12px] font-medium text-ink-muted pl-1 whitespace-nowrap">
                  Pick next color
                </span>
              )}
            </>
          )}
        </div>
      </footer>

      {/* Full-Artwork Award Celebration Popup on 100% Completion */}
      {showCompleteBanner && (
        <CompletionAwardModal
          scene={scene}
          palette={displayPalette}
          artworkDataUrl={awardArtworkUrl}
          totalRegions={totalCount}
          nextStageScene={nextStageScene}
          onClose={() => setShowCompleteBanner(false)}
          onAllMaps={handleBack}
          onNextStage={(id) => onSelectScene(id)}
          onExportPng={handleExport}
          onReplay={handleClear}
        />
      )}
    </div>
  );
}

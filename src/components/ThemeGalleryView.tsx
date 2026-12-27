import { useEffect, useMemo, useState } from 'react';
import { PersistedStudioState, SceneCategory, SceneId } from '../types';
import { SCENE_CATEGORIES, getAllScenes, getResolvedSceneStats } from '../data/scenes';
import { Icon } from './Icon';
import { PaginationBar } from './PaginationBar';
import { SceneSvg } from './SceneSvg';

const GALLERY_PAGE_SIZE = 12;

interface ThemeGalleryViewProps {
  state: PersistedStudioState;
  onOpenScene: (id: SceneId) => void;
}

type ColorMood = 'all' | 'cool' | 'neon' | 'pastel' | 'jewel' | 'warm';

const COLOR_MOODS: { id: ColorMood; label: string }[] = [
  { id: 'all', label: 'All Moods' },
  { id: 'cool', label: 'Ocean & Icy' },
  { id: 'neon', label: 'Neon & Cosmic' },
  { id: 'pastel', label: 'Pastel & Mint' },
  { id: 'jewel', label: 'Jewel & Floral' },
  { id: 'warm', label: 'Warm & Earthy' },
];

function getSceneMood(preferredPalette?: string, id?: string): Exclude<ColorMood, 'all'> {
  if (preferredPalette === 'coral-lagoon' || preferredPalette === 'nordic-glacier') return 'cool';
  if (preferredPalette === 'midnight-aurora') return 'neon';
  if (preferredPalette === 'spring-pastel') return 'pastel';
  if (preferredPalette === 'festive-lantern' || preferredPalette === 'botanical-meadow') return 'jewel';
  if (id === 'ocean-jellyreef' || id === 'arch-crystal' || id === 'arch-rotunda') return 'cool';
  if (id === 'neon-diner') return 'pastel';
  return 'warm';
}

export function ThemeGalleryView({ state, onOpenScene }: ThemeGalleryViewProps) {
  const [filter, setFilter] = useState<'all' | SceneCategory>('all');
  const [mood, setMood] = useState<ColorMood>('all');
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'artwork' | 'canvas'>('artwork');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);

  const allScenes = getAllScenes();

  const visibleScenes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allScenes.filter((s) => {
      if (filter !== 'all' && s.category !== filter) return false;
      if (mood !== 'all' && getSceneMood(s.preferredPalette, s.id) !== mood) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.categoryLabel.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    });
  }, [allScenes, filter, mood, query]);

  useEffect(() => {
    setPage(1);
  }, [filter, mood, query]);

  const totalPages = Math.max(1, Math.ceil(visibleScenes.length / GALLERY_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedScenes = useMemo(() => {
    const start = (safePage - 1) * GALLERY_PAGE_SIZE;
    return visibleScenes.slice(start, start + GALLERY_PAGE_SIZE);
  }, [visibleScenes, safePage]);

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resumeCandidate = useMemo(() => {
    const active = allScenes.find((s) => s.id === state.activeSceneId);
    if (active) {
      const st = getResolvedSceneStats(active, state.scenes[active.id]);
      if (st.painted > 0 && !st.isComplete) return { scene: active, stats: st };
    }
    for (const s of allScenes) {
      const st = getResolvedSceneStats(s, state.scenes[s.id]);
      if (st.painted > 0 && !st.isComplete) return { scene: s, stats: st };
    }
    return null;
  }, [allScenes, state.activeSceneId, state.scenes]);

  const hasExtraFilter = mood !== 'all' || viewMode !== 'artwork';

  return (
    <div className="flex flex-col gap-3.5 md:gap-5">
      {/* Compact Search & Filter Bar (no noisy intro dump on mobile) */}
      <section className="flex flex-col gap-2.5 md:gap-3">
        <div className="flex items-center justify-between gap-2.5">
          <div className="hidden md:flex flex-col">
            <h1 className="font-headline text-[26px] font-semibold text-ink leading-tight">
              Gallery
            </h1>
            <p className="text-[13.5px] text-ink-muted">
              Choose a canvas to start painting
            </p>
          </div>

          <div className="flex items-center gap-2 flex-1 md:flex-initial">
            <div className="relative flex-1 md:w-64">
              <Icon
                name="search"
                className="text-[18px] text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search artwork…"
                aria-label="Search gallery scenes"
                className="w-full h-10 pl-9 pr-3 rounded-full bg-surface-lowest border border-outline-variant text-[13.5px] text-ink placeholder:text-ink-muted/70 focus:outline-none focus:border-primary"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              aria-label="Filter and view options"
              className={`shrink-0 inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full border text-[13px] font-semibold transition-colors ${
                showFilters || hasExtraFilter
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-lowest text-ink border-outline-variant hover:bg-surface'
              }`}
            >
              <Icon name="tune" className="text-[18px]" />
              <span className="hidden sm:inline">Filter</span>
            </button>
          </div>
        </div>

        {/* Single Horizontal Swipeable Category Strip (never wraps into a wall of pills on mobile!) */}
        <div
          role="group"
          aria-label="Filter categories"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-nowrap -mx-3.5 px-3.5 md:mx-0 md:px-0 py-0.5"
        >
          {SCENE_CATEGORIES.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.id)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-[13px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-lowest border border-outline-variant text-ink-muted hover:bg-surface hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Collapsible Secondary Filters (Color Mood + Preview/Progress Toggle) */}
        {showFilters && (
          <div className="bg-surface-lowest border border-outline-variant rounded-[14px] p-3.5 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-ink-muted">
                Preview Style
              </span>
              <div className="inline-flex items-center gap-1 p-0.5 bg-surface rounded-full border border-outline-variant">
                <button
                  type="button"
                  onClick={() => setViewMode('artwork')}
                  className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-colors ${
                    viewMode === 'artwork'
                      ? 'bg-primary text-on-primary'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  Artwork
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('canvas')}
                  className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-colors ${
                    viewMode === 'canvas'
                      ? 'bg-primary text-on-primary'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  My Progress
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[12px] font-semibold uppercase tracking-wide text-ink-muted">
                Color Mood
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {COLOR_MOODS.map((m) => {
                  const active = mood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setMood(m.id)}
                      className={`px-3 py-1 rounded-full text-[12px] font-semibold border transition-colors ${
                        active
                          ? 'bg-secondary-container text-on-secondary-container border-secondary'
                          : 'bg-surface-low border-outline-variant text-ink-muted hover:bg-surface hover:text-ink'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Sleek 1-Row Resume Strip (only when a canvas is in progress) */}
      {resumeCandidate && (
        <section
          onClick={() => onOpenScene(resumeCandidate.scene.id)}
          className="flex items-center justify-between gap-3 bg-surface-lowest border border-outline-variant rounded-[14px] p-2.5 pr-3.5 cursor-pointer hover:border-primary transition-colors studio-shadow-sm"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-14 h-9 rounded-[9px] overflow-hidden bg-surface-low shrink-0">
              {resumeCandidate.scene.previewImage ? (
                <img
                  src={resumeCandidate.scene.previewImage}
                  alt={resumeCandidate.scene.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-secondary">
                  <Icon name="brush" className="text-[18px]" />
                </div>
              )}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-headline text-[14.5px] font-semibold text-ink truncate leading-tight">
                {resumeCandidate.scene.title}
              </span>
              <span className="text-[11.5px] text-secondary font-semibold">
                {resumeCandidate.stats.pct}% painted · Continue
              </span>
            </div>
          </div>
          <span className="shrink-0 inline-flex items-center justify-center w-8 h-8 rounded-full bg-primary text-on-primary">
            <Icon name="play_arrow" filled className="text-[18px]" />
          </span>
        </section>
      )}

      {/* Clean Artwork-First Gallery Grid */}
      {visibleScenes.length === 0 ? (
        <div className="bg-surface-lowest border border-outline-variant rounded-[16px] p-10 text-center text-ink-muted text-[14px]">
          No artwork matches your filter. Try clearing the search or choosing another category.
        </div>
      ) : (
        <>
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6 items-stretch">
          {pagedScenes.map((scene) => {
            const saved = state.scenes[scene.id];
            const fills = saved?.fills ?? {};
            const stats = getResolvedSceneStats(scene, saved);

            const artworkImg = scene.previewImage || scene.mapDesignImage;

            const canvasImg = saved?.brushDataUrl
              ? saved.brushDataUrl
              : saved?.sampleFilled && scene.previewImage
                ? scene.previewImage
                : scene.lineArtImage || scene.previewImage;
            const isMonochromeFallback =
              !saved?.brushDataUrl && !saved?.sampleFilled && !scene.lineArtImage && !!scene.previewImage;

            return (
              <article
                key={scene.id}
                onClick={() => onOpenScene(scene.id)}
                className="flex flex-col bg-surface-lowest border border-outline-variant rounded-[16px] overflow-hidden group cursor-pointer hover:border-primary/60 transition-colors studio-shadow-sm"
              >
                <div className="relative aspect-[16/10] bg-surface-low overflow-hidden">
                  {viewMode === 'artwork' && artworkImg ? (
                    <img
                      src={artworkImg}
                      alt={scene.title}
                      referrerPolicy="no-referrer"
                      decoding="async"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : canvasImg ? (
                    <img
                      src={canvasImg}
                      alt={`${scene.title} progress`}
                      referrerPolicy="no-referrer"
                      decoding="async"
                      className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                        isMonochromeFallback ? 'grayscale contrast-125 opacity-60' : ''
                      }`}
                    />
                  ) : (
                    <SceneSvg
                      scene={scene}
                      fills={fills}
                      showLabels={!stats.isComplete}
                      hideLabelsAfterFill
                    />
                  )}
                  {stats.isComplete && (
                    <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-secondary text-on-secondary text-[11px] font-semibold shadow-sm">
                      <Icon name="check" className="text-[14px]" />
                      Done
                    </span>
                  )}
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex flex-col min-w-0">
                    <h2 className="font-headline text-[16.5px] font-semibold text-ink truncate leading-snug">
                      {scene.title}
                    </h2>
                    <span className="text-[12px] text-ink-muted truncate">
                      {stats.isComplete
                        ? 'Completed'
                        : stats.painted > 0
                          ? `${stats.pct}% painted`
                          : scene.categoryLabel}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenScene(scene.id);
                    }}
                    className="shrink-0 inline-flex items-center justify-center h-8 px-3.5 bg-primary text-on-primary rounded-full text-[12.5px] font-semibold hover:bg-primary-container transition-colors"
                  >
                    {stats.isComplete ? 'View' : stats.painted > 0 ? 'Continue' : 'Paint'}
                  </button>
                </div>

                {stats.painted > 0 && !stats.isComplete && (
                  <div className="h-1 w-full bg-surface-high">
                    <div
                      className="h-full bg-secondary transition-all duration-300"
                      style={{ width: `${Math.min(100, Math.max(4, stats.pct))}%` }}
                    />
                  </div>
                )}
              </article>
            );
          })}
        </section>
        <PaginationBar
          currentPage={safePage}
          totalItems={visibleScenes.length}
          pageSize={GALLERY_PAGE_SIZE}
          onPageChange={handlePageChange}
          itemLabel="artworks"
        />
        </>
      )}
    </div>
  );
}

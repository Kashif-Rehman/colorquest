import { useState } from 'react';
import { PersistedStudioState, SceneId } from '../types';
import { ALL_LETTERS, formatRangeAsNumbers, letterToNumber } from '../data/palettes';
import { computeLetterMastery } from '../data/badges';
import { getAllPlayableScenes, getResolvedSceneStats } from '../data/scenes';
import { Icon } from './Icon';
import { PaginationBar } from './PaginationBar';
import { SceneSvg } from './SceneSvg';
import { VectorArtworkPreview } from './VectorArtworkPreview';
import { getPureVectorScene } from '../data/vectorScenes';

const ARTWORKS_PAGE_SIZE = 8;

interface MyArtworksViewProps {
  state: PersistedStudioState;
  onOpenScene: (id: SceneId) => void;
  onResetScene: (id: SceneId) => void;
}

export function MyArtworksView({ state, onOpenScene, onResetScene }: MyArtworksViewProps) {
  const [previewMode, setPreviewMode] = useState<'artwork' | 'canvas'>('artwork');
  const [page, setPage] = useState(1);

  const activeEntries = getAllPlayableScenes().map((scene) => {
    const saved = state.scenes[scene.id];
    const fills = saved?.fills ?? {};
    const stats = getResolvedSceneStats(scene, saved);
    return {
      scene,
      fills,
      savedAt: saved?.savedAt,
      stats,
    };
  });

  const startedEntries = activeEntries.filter((e) => e.stats.painted > 0);
  const totalPages = Math.max(1, Math.ceil(startedEntries.length / ARTWORKS_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedEntries = startedEntries.slice(
    (safePage - 1) * ARTWORKS_PAGE_SIZE,
    safePage * ARTWORKS_PAGE_SIZE
  );
  const completedCount = activeEntries.filter((e) => e.stats.isComplete).length;
  const totalPaintedRegions = activeEntries.reduce((acc, e) => acc + e.stats.painted, 0);
  const totalRegions = activeEntries.reduce((acc, e) => acc + e.stats.total, 0);
  const mastery = computeLetterMastery(state);
  const unlockedLetters = ALL_LETTERS.filter((l) => mastery[l].painted > 0);
  const letterRange =
    unlockedLetters.length > 0
      ? `${letterToNumber(unlockedLetters[0])}–${letterToNumber(
          unlockedLetters[unlockedLetters.length - 1]
        )}`
      : '—';

  return (
    <div className="flex flex-col gap-6">
      {/* Exact Stitch Studio Summary Metrics */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        <article className="bg-surface-lowest border border-outline-variant rounded-[16px] p-6 flex items-center gap-4">
          <div className="w-12 h-12 rounded-[12px] bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
            <Icon name="verified" filled className="text-[24px]" />
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-[28px] font-semibold text-ink tabular-nums leading-tight">
              {completedCount}
            </span>
            <span className="text-[12px] font-semibold text-ink-muted">Completed Paintings</span>
          </div>
        </article>

        <article className="bg-surface-lowest border border-outline-variant rounded-[16px] p-6 flex items-center gap-4">
          <div className="w-12 h-12 rounded-[12px] bg-surface-variant text-ink-muted flex items-center justify-center shrink-0">
            <Icon name="palette" className="text-[24px]" />
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-[28px] font-semibold text-ink tabular-nums leading-tight">
              {totalPaintedRegions} / {totalRegions}
            </span>
            <span className="text-[12px] font-semibold text-ink-muted">Numbered Regions Painted</span>
          </div>
        </article>

        <article className="bg-surface-lowest border border-outline-variant rounded-[16px] p-6 flex items-center gap-4">
          <div className="w-12 h-12 rounded-[12px] bg-surface text-primary flex items-center justify-center shrink-0">
            <Icon name="pin" className="text-[24px]" />
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-[28px] font-semibold text-ink tabular-nums leading-tight">
              {letterRange}
            </span>
            <span className="text-[12px] font-semibold text-ink-muted">Pigment Numbers Unlocked</span>
          </div>
        </article>
      </section>

      {/* Portfolio Section Header */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <h1 className="font-headline text-[22px] font-semibold text-ink">
              Your Studio Portfolio
            </h1>
            <span className="text-[12px] font-semibold text-ink-muted">
              {startedEntries.length} Active Canvases
            </span>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-surface rounded-full border border-outline-variant">
            <button
              type="button"
              onClick={() => setPreviewMode('artwork')}
              className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-colors ${
                previewMode === 'artwork'
                  ? 'bg-surface-lowest text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              Gallery Art
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('canvas')}
              className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-colors ${
                previewMode === 'canvas'
                  ? 'bg-surface-lowest text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              My Canvas
            </button>
          </div>
        </div>

        {/* Exact Stitch 2-Column Portfolio Cards */}
        {startedEntries.length === 0 ? (
          <article className="bg-surface-lowest border border-outline-variant rounded-[16px] studio-shadow p-8 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-12 h-12 rounded-[12px] bg-surface text-primary flex items-center justify-center">
              <Icon name="palette" className="text-[24px]" />
            </div>
            <h2 className="font-headline text-[20px] font-semibold text-ink">
              No Painted Canvases Yet
            </h2>
            <p className="text-[14px] text-ink-muted max-w-md">
              Start coloring any map or storybook scene in the Painting Studio to build your saved portfolio.
            </p>
            <button
              type="button"
              onClick={() => onOpenScene('map-easy-cove')}
              className="mt-1 inline-flex items-center gap-2 h-10 px-5 bg-primary text-on-primary rounded-[12px] text-[14px] font-semibold hover:bg-primary-container transition-colors"
            >
              <Icon name="brush" className="text-[18px]" />
              Open Painting Studio
            </button>
          </article>
        ) : (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {pagedEntries.map(({ scene, fills, stats }) => {
            const left = stats.total - stats.painted;
            const previewImg = scene.previewImage || scene.mapDesignImage;
            const savedSnap = state.scenes[scene.id]?.brushDataUrl;
            const canvasImg =
              savedSnap ||
              (state.scenes[scene.id]?.sampleFilled && scene.previewImage
                ? scene.previewImage
                : scene.lineArtImage || scene.previewImage);
            const vectorScene = getPureVectorScene(scene.vectorSceneId);
            const isMonochromeFallback =
              !vectorScene &&
              !savedSnap &&
              !state.scenes[scene.id]?.sampleFilled &&
              !scene.lineArtImage &&
              !!scene.previewImage;
            return (
              <article
                key={scene.id}
                className="h-full flex flex-col bg-surface-lowest border border-outline-variant rounded-[16px] studio-shadow overflow-hidden"
              >
                <div className="relative aspect-[16/9] bg-surface-low overflow-hidden">
                  {vectorScene ? (
                    <VectorArtworkPreview
                      scene={vectorScene}
                      completedIds={state.scenes[scene.id]?.completedRegionIds}
                      showCompleted={previewMode === 'artwork' || stats.isComplete}
                      className="w-full h-full block"
                    />
                  ) : previewMode === 'artwork' && previewImg ? (
                    <img
                      src={previewImg}
                      alt={scene.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : canvasImg ? (
                    <img
                      src={canvasImg}
                      alt={`${scene.title} saved canvas`}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${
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
                  {/* Exact Stitch Top-Right Status Pill */}
                  <span
                    className={`absolute top-3 right-3 px-4 py-1 rounded-full text-[12px] font-semibold tabular-nums ${
                      stats.isComplete
                        ? 'bg-secondary text-on-secondary'
                        : 'bg-surface-lowest text-ink border border-outline-variant'
                    }`}
                  >
                    {stats.isComplete ? '100% Complete' : `${stats.pct}% Painted`}
                  </span>
                </div>

                <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <h2 className="font-headline text-[22px] font-semibold text-ink">
                      {scene.title}
                    </h2>
                    <p className="text-[14px] text-ink-muted">
                      {stats.isComplete
                        ? `All ${stats.total} numbered regions painted · ${scene.categoryLabel}`
                        : `${left} region${left === 1 ? '' : 's'} remaining (Numbers ${formatRangeAsNumbers(scene.letterRange)})`}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-outline-variant">
                    <span className="font-mono text-[12px] text-ink-muted tabular-nums">
                      {stats.painted} / {stats.total} Regions
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onResetScene(scene.id)}
                        title="Reset canvas"
                        aria-label={`Reset ${scene.title}`}
                        className="inline-flex items-center justify-center w-10 h-10 bg-surface-lowest text-ink-muted border border-outline-variant rounded-[12px] hover:bg-surface-low hover:text-ink transition-colors"
                      >
                        <Icon name="refresh" className="text-[18px]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenScene(scene.id)}
                        className={`inline-flex items-center gap-1.5 h-10 px-4 rounded-[12px] text-[14px] font-semibold transition-colors ${
                          stats.isComplete
                            ? 'bg-surface-lowest text-ink border border-outline-variant hover:bg-surface-low'
                            : 'bg-primary text-on-primary hover:bg-primary-container'
                        }`}
                      >
                        {stats.isComplete ? 'Reopen Canvas' : 'Continue Painting'}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        <PaginationBar
          currentPage={safePage}
          totalItems={startedEntries.length}
          pageSize={ARTWORKS_PAGE_SIZE}
          onPageChange={(p) => {
            setPage(p);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          itemLabel="artworks"
        />
        </>
        )}
      </section>
    </div>
  );
}

import { useState } from 'react';
import { PersistedStudioState, SceneDef, SceneId } from '../types';
import { formatRangeAsNumbers } from '../data/palettes';
import { MAP_DESIGN_IDS, getResolvedSceneStats, getSceneById } from '../data/scenes';
import { Icon } from './Icon';
import { SceneSvg } from './SceneSvg';

interface MapDesignsViewProps {
  state: PersistedStudioState;
  onOpenScene: (id: SceneId) => void;
  hiddenSceneIds?: string[];
  isAdmin?: boolean;
}

type MapFilter = 'all' | 'unstarted' | 'in-progress' | 'islands';

const DIFFICULTY_BADGE: Record<NonNullable<SceneDef['difficulty']>, string> = {
  Easy: 'bg-secondary-container text-on-secondary-container',
  Medium: 'bg-surface-high text-ink',
  Challenging: 'bg-[#FEF3C7] text-[#92400E] dark:bg-[#453208] dark:text-[#FCD34D]',
  Hard: 'bg-[#FFEDD5] text-[#9A3412] dark:bg-[#4A1D08] dark:text-[#FDBA74]',
  Master: 'bg-primary text-on-primary',
};

export function MapDesignsView({
  state,
  onOpenScene,
  hiddenSceneIds = [],
  isAdmin = false,
}: MapDesignsViewProps) {
  const [filter, setFilter] = useState<MapFilter>('all');

  const hiddenSet = new Set(hiddenSceneIds);
  const mapScenes = MAP_DESIGN_IDS
    .filter((id) => isAdmin || !hiddenSet.has(id))
    .map((id) => getSceneById(id));
  const mapEntries = mapScenes.map((scene, idx) => {
    const saved = state.scenes[scene.id];
    const fills = saved?.fills ?? {};
    const stats = getResolvedSceneStats(scene, saved);
    const prevScene = idx > 0 ? mapScenes[idx - 1] : null;
    const unlocked =
      !prevScene || getResolvedSceneStats(prevScene, state.scenes[prevScene.id]).isComplete;
    const status = stats.painted === 0 ? 'unstarted' : stats.isComplete ? 'complete' : 'in-progress';
    return { scene, fills, stats, status, unlocked, prevScene, stageNumber: idx + 1 };
  });

  const totalUnpainted = mapEntries.reduce((acc, item) => acc + (item.stats.total - item.stats.painted), 0);
  const readyCount = mapEntries.filter((e) => !e.stats.isComplete).length;

  const visibleEntries = mapEntries.filter((entry) => {
    if (filter === 'all') return true;
    if (filter === 'islands') return entry.scene.mapKind === 'islands';
    return entry.status === filter;
  });

  const filters: { id: MapFilter; label: string }[] = [
    { id: 'all', label: `All Stages (${mapEntries.length})` },
    { id: 'unstarted', label: 'Unstarted' },
    { id: 'in-progress', label: 'In Progress' },
    { id: 'islands', label: 'Islands & Coasts' },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Exact Stitch Intro Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-surface-lowest border border-outline-variant rounded-[16px] studio-shadow p-6 items-center">
        <div className="lg:col-span-7 flex flex-col gap-1">
          <span className="text-[12px] font-semibold text-secondary tracking-[0.2px]">
            PROGRESSIVE ATLAS STAGES · 1 TO {mapEntries.length}
          </span>
          <h1 className="font-headline text-[28px] font-semibold text-ink leading-tight">
            Map Designs Ready to Colour
          </h1>
          <p className="text-[14px] text-ink-muted max-w-prose">
            Each atlas opens in a clean full-screen canvas and scales in detail across {mapEntries.length} stages using the full 1–60 artist spectrum.
          </p>
        </div>
        <div className="lg:col-span-5 grid grid-cols-3 gap-4">
          <div className="p-4 rounded-[12px] bg-surface-low border border-outline-variant flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-ink-muted">Stages Left</span>
            <span className="font-headline text-[22px] font-semibold text-ink tabular-nums">
              {readyCount} / {mapEntries.length}
            </span>
          </div>
          <div className="p-4 rounded-[12px] bg-surface-low border border-outline-variant flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-ink-muted">Unpainted</span>
            <span className="font-headline text-[22px] font-semibold text-primary tabular-nums">
              {totalUnpainted}
            </span>
          </div>
          <div className="p-4 rounded-[12px] bg-surface-low border border-outline-variant flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-ink-muted">Pigment Key</span>
            <span className="font-headline text-[22px] font-semibold text-secondary">1–60</span>
          </div>
        </div>
      </section>

      {/* Filter Bar */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div role="group" aria-label="Filter uncolored maps" className="flex flex-wrap items-center gap-2">
          {filters.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-4 py-2 rounded-full text-[14px] font-semibold transition-colors ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-lowest border border-outline-variant text-ink-muted hover:bg-surface'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[12px] text-ink-muted tabular-nums">
          Ordered Easy → Master
        </span>
      </section>

      {/* Progressive Multi-Stage Map Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {visibleEntries.map(({ scene, fills, stats, unlocked, prevScene, stageNumber }) => {
          const left = stats.total - stats.painted;
          const savedSnap = state.scenes[scene.id]?.brushDataUrl;
          const cardImg = savedSnap || scene.mapDesignImage || scene.lineArtImage;
          return (
            <article
              key={scene.id}
              onClick={() => onOpenScene(scene.id)}
              className="h-full flex flex-col justify-between bg-surface-lowest border border-outline-variant rounded-none studio-shadow overflow-hidden group cursor-pointer"
            >
              <div className="relative aspect-[16/9] bg-surface-low overflow-hidden rounded-none">
                {cardImg ? (
                  <img
                    src={cardImg}
                    alt={`${scene.title} map`}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover transition-transform duration-300 ${
                      unlocked ? 'group-hover:scale-105' : 'grayscale-[70%] opacity-65'
                    }`}
                  />
                ) : (
                  <SceneSvg scene={scene} fills={fills} showLabels />
                )}

                {!unlocked && (
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent flex flex-col items-center justify-center gap-1.5 p-4 text-center text-white">
                    <span className="w-11 h-11 rounded-full bg-white/15 backdrop-blur-sm border border-white/30 flex items-center justify-center">
                      <Icon name="lock" className="text-[22px]" />
                    </span>
                    <span className="text-[12.5px] font-medium">
                      Complete {prevScene?.title ?? 'previous stage'} first
                    </span>
                  </div>
                )}

                {/* Top-Left Stage & Progress Label */}
                <span
                  className={`absolute top-3 left-3 px-3.5 py-1 rounded-full bg-surface-lowest/95 border border-outline-variant text-[12px] font-semibold tabular-nums ${
                    !unlocked
                      ? 'text-ink-muted'
                      : stats.isComplete
                        ? 'text-secondary'
                        : stats.painted > 0
                          ? 'text-primary'
                          : 'text-ink'
                  }`}
                >
                  {!unlocked
                    ? 'Locked'
                    : stats.isComplete
                      ? '100% · Completed'
                      : stats.painted === 0
                        ? `${stats.total} Sections`
                        : `${stats.pct}% · ${left} Left`}
                </span>

                {/* Top-Right Progressive Difficulty Badge */}
                {scene.difficulty && (
                  <span
                    className={`absolute top-3 right-3 px-3 py-1 rounded-full text-[12px] font-semibold shadow-xs ${DIFFICULTY_BADGE[scene.difficulty]}`}
                  >
                    Stage {stageNumber} · {scene.difficulty}
                  </span>
                )}
              </div>

              <div className="p-6 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <h2 className="font-headline text-[22px] font-semibold text-ink">
                      {scene.title}
                    </h2>
                    <p className="text-[14px] text-ink-muted">{scene.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenScene(scene.id);
                    }}
                    className={`shrink-0 inline-flex items-center gap-1 h-10 px-5 rounded-[12px] text-[14px] font-semibold transition-colors whitespace-nowrap ${
                      !unlocked
                        ? 'bg-surface-high text-ink-muted border border-outline-variant'
                        : 'bg-primary text-on-primary hover:bg-primary-container'
                    }`}
                  >
                    {!unlocked
                      ? 'Locked'
                      : stats.isComplete
                        ? 'Repaint'
                        : stats.painted > 0
                          ? 'Continue'
                          : 'Open Map'}
                  </button>
                </div>

                <div className="flex items-center justify-between font-mono text-[12px] text-secondary tabular-nums">
                  <span>
                    Numbers {formatRangeAsNumbers(scene.letterRange)} · {stats.total} Sections
                  </span>
                  <span>
                    {stats.painted} / {stats.total} painted
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}

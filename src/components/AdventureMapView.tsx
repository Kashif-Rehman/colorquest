import { useMemo, useState } from 'react';
import { PersistedStudioState, SceneId } from '../types';
import { ADVENTURE_CHAPTERS, ADVENTURE_META, AdventureChapter } from '../data/adventure';
import { getResolvedSceneStats, getSceneById } from '../data/scenes';
import { Icon } from './Icon';

interface AdventureMapViewProps {
  state: PersistedStudioState;
  onOpenScene: (id: SceneId) => void;
  hiddenSceneIds?: string[];
  isAdmin?: boolean;
}

interface ChapterProgress {
  chapter: AdventureChapter;
  unlocked: boolean;
  isComplete: boolean;
  painted: number;
  total: number;
  pct: number;
  lockedByChapter: AdventureChapter | null;
  previewImage?: string;
}

function buildRoutePath(chapters: AdventureChapter[]): string {
  if (chapters.length === 0) return '';
  const pts = chapters.map((c) => ({
    x: c.mapCoords.x * 10,
    y: c.mapCoords.y * 4.4,
  }));
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const midX = (prev.x + curr.x) / 2;
    d += ` C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  return d;
}

function buildSegmentPath(a: AdventureChapter, b: AdventureChapter): string {
  const x1 = a.mapCoords.x * 10;
  const y1 = a.mapCoords.y * 4.4;
  const x2 = b.mapCoords.x * 10;
  const y2 = b.mapCoords.y * 4.4;
  const midX = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
}

export function AdventureMapView({
  state,
  onOpenScene,
  hiddenSceneIds = [],
  isAdmin = false,
}: AdventureMapViewProps) {
  const visibleChapters = useMemo(() => {
    if (isAdmin || hiddenSceneIds.length === 0) return ADVENTURE_CHAPTERS;
    const hiddenSet = new Set(hiddenSceneIds);
    const filtered = ADVENTURE_CHAPTERS.filter((ch) => !hiddenSet.has(ch.sceneId));
    return filtered.length > 0 ? filtered : ADVENTURE_CHAPTERS;
  }, [isAdmin, hiddenSceneIds]);

  const entries = useMemo<ChapterProgress[]>(() => {
    const out: ChapterProgress[] = [];
    for (let i = 0; i < visibleChapters.length; i++) {
      const ch = visibleChapters[i];
      const scene = getSceneById(ch.sceneId);
      const stats = getResolvedSceneStats(scene, state.scenes[ch.sceneId]);
      const prevComplete = i === 0 ? true : out[i - 1].isComplete;
      out.push({
        chapter: ch,
        unlocked: prevComplete,
        isComplete: stats.isComplete,
        painted: stats.painted,
        total: stats.total,
        pct: stats.pct,
        lockedByChapter: prevComplete ? null : visibleChapters[i - 1],
        previewImage: scene.previewImage,
      });
    }
    return out;
  }, [state.scenes, visibleChapters]);

  const completedCount = entries.filter((e) => e.isComplete).length;
  const allComplete = completedCount === entries.length;
  const currentActiveEntry =
    entries.find((e) => e.unlocked && !e.isComplete) ?? entries[entries.length - 1];

  const [selectedNum, setSelectedNum] = useState<number>(() => currentActiveEntry.chapter.chapter);
  const selected =
    entries.find((e) => e.chapter.chapter === selectedNum) ?? currentActiveEntry;

  const fullPathD = useMemo(() => buildRoutePath(visibleChapters), [visibleChapters]);

  const overallPct = Math.round((completedCount / entries.length) * 100);

  return (
    <div className="flex flex-col gap-6 md:gap-8">
      {/* Chronicle Intro Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pt-1">
        <div className="flex flex-col gap-2 max-w-2xl">
          <p className="text-[12.5px] font-semibold text-secondary tracking-wide">
            Story Expedition · {completedCount} of {entries.length} Chapters Restored
          </p>
          <h1
            className="font-headline text-[30px] sm:text-[38px] font-semibold text-ink leading-[1.12] tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            {ADVENTURE_META.title}
          </h1>
          <p className="text-[14.5px] sm:text-[15px] text-ink-muted leading-relaxed">
            {ADVENTURE_META.subtitle}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <div className="flex flex-col gap-1.5 min-w-[168px]">
            <div className="flex items-center justify-between text-[12px] font-medium text-ink-muted tabular-nums">
              <span>Journey Progress</span>
              <span className="font-mono font-semibold text-ink">{overallPct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-high overflow-hidden">
              <div
                className="h-full rounded-full bg-secondary transition-all duration-300"
                style={{ width: `${Math.max(allComplete ? 100 : 0, overallPct)}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenScene(currentActiveEntry.chapter.sceneId)}
            className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-[12px] bg-primary text-on-primary text-[14px] font-semibold hover:bg-primary-container transition-colors whitespace-nowrap shrink-0"
          >
            <Icon name={allComplete ? 'visibility' : 'brush'} className="text-[18px]" />
            <span>
              {allComplete
                ? 'View Finale'
                : currentActiveEntry.painted > 0
                  ? `Continue Ch. ${currentActiveEntry.chapter.chapter}`
                  : `Start Chapter ${currentActiveEntry.chapter.chapter}`}
            </span>
          </button>
        </div>
      </section>

      {/* Interactive Cartographic Expedition Map */}
      <section
        aria-label="Adventure expedition map"
        className="relative w-full rounded-[20px] border border-outline-variant bg-surface-lowest overflow-hidden studio-shadow-sm"
      >
        <div className="relative w-full aspect-[16/9] sm:aspect-[2.15/1] min-h-[250px] max-h-[460px] bg-gradient-to-br from-[#F4EDE0] via-[#EFE7D6] to-[#E6ECF0] dark:from-[#1A2024] dark:via-[#1F2529] dark:to-[#182328] overflow-hidden">
          {/* Topographic contour rings, subtle atlas grid & compass rose */}
          <svg
            viewBox="0 0 1000 440"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {/* Fine cartography latitude / longitude lines */}
            <g stroke="currentColor" className="text-ink/8" strokeWidth="1">
              <line x1="0" y1="110" x2="1000" y2="110" />
              <line x1="0" y1="220" x2="1000" y2="220" />
              <line x1="0" y1="330" x2="1000" y2="330" />
              <line x1="200" y1="0" x2="200" y2="440" />
              <line x1="400" y1="0" x2="400" y2="440" />
              <line x1="600" y1="0" x2="600" y2="440" />
              <line x1="800" y1="0" x2="800" y2="440" />
            </g>

            {/* Organic topographic elevation silhouettes representing the 6 realms */}
            <g fill="none" stroke="currentColor" className="text-secondary/20" strokeWidth="1.2">
              <ellipse cx="110" cy="304" rx="110" ry="74" />
              <ellipse cx="110" cy="304" rx="152" ry="104" strokeOpacity="0.6" />
              <ellipse cx="280" cy="136" rx="108" ry="72" />
              <ellipse cx="280" cy="136" rx="146" ry="96" strokeOpacity="0.6" />
              <ellipse cx="460" cy="295" rx="118" ry="78" />
              <ellipse cx="630" cy="119" rx="112" ry="74" />
              <ellipse cx="780" cy="286" rx="104" ry="72" />
              <ellipse cx="900" cy="136" rx="92" ry="66" />
              <ellipse cx="900" cy="136" rx="128" ry="92" strokeOpacity="0.55" />
            </g>

            {/* Subtle compass rose watermark in lower-right corner */}
            <g transform="translate(918, 368)" className="text-ink/20" stroke="currentColor" fill="none">
              <circle r="34" strokeWidth="1" />
              <circle r="27" strokeWidth="0.6" strokeDasharray="3 4" />
              <polygon points="0,-29 5,-5 0,-11 -5,-5" fill="currentColor" opacity="0.45" />
              <polygon points="0,29 5,5 0,11 -5,5" opacity="0.3" />
              <polygon points="29,0 5,5 11,0 5,-5" opacity="0.3" />
              <polygon points="-29,0 -5,5 -11,0 -5,-5" opacity="0.3" />
              <text x="0" y="-37" textAnchor="middle" fontSize="9" fontWeight="600" fill="currentColor" stroke="none">
                N
              </text>
            </g>

            {/* Full base dashed expedition trail */}
            <path
              d={fullPathD}
              fill="none"
              stroke="currentColor"
              className="text-ink/25"
              strokeWidth="3.5"
              strokeDasharray="8 9"
              strokeLinecap="round"
            />

            {/* Illuminated trail segments for every unlocked/completed leg */}
            {entries.slice(0, -1).map((entry, idx) => {
              const next = entries[idx + 1];
              if (!entry.isComplete) return null;
              return (
                <path
                  key={`seg-${entry.chapter.chapter}`}
                  d={buildSegmentPath(entry.chapter, next.chapter)}
                  fill="none"
                  stroke="#2A7F62"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
              );
            })}
          </svg>

          {/* Subtle Realm Labels along top & bottom margins (desktop) */}
          <div className="hidden md:flex items-center justify-between px-6 pt-4 relative z-10 pointer-events-none text-[11.5px] font-medium text-ink-muted">
            <span>Chapter 1 · Dawn Coast</span>
            <span>Chapter 6 · Aurora Citadel</span>
          </div>

          {/* 6 Interactive Circular Medallion Nodes */}
          {entries.map((entry) => {
            const { chapter, unlocked, isComplete } = entry;
            const isSelected = selected.chapter.chapter === chapter.chapter;
            const isActiveNext = currentActiveEntry.chapter.chapter === chapter.chapter && !isComplete;

            return (
              <button
                key={chapter.sceneId}
                type="button"
                onClick={() => setSelectedNum(chapter.chapter)}
                style={{
                  left: `${chapter.mapCoords.x}%`,
                  top: `${chapter.mapCoords.y}%`,
                }}
                aria-label={`Chapter ${chapter.chapter}: ${chapter.title}${
                  isComplete ? ' (Completed)' : unlocked ? ' (Unlocked)' : ' (Locked)'
                }`}
                aria-pressed={isSelected}
                className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5 focus-visible:outline-none z-20"
              >
                <span
                  className={`relative w-11 h-11 sm:w-14 sm:h-14 md:w-[70px] md:h-[70px] rounded-full overflow-hidden border-[3px] transition-transform duration-150 ${
                    isSelected
                      ? 'scale-110 border-primary ring-4 ring-primary/25 shadow-lg'
                      : isComplete
                        ? 'border-secondary shadow-md group-hover:scale-105'
                        : isActiveNext
                          ? 'border-primary shadow-md group-hover:scale-105'
                          : unlocked
                            ? 'border-surface-lowest shadow-md group-hover:scale-105'
                            : 'border-outline-variant/80 shadow-sm opacity-90 group-hover:scale-105'
                  }`}
                >
                  {entry.previewImage ? (
                    <img
                      src={entry.previewImage}
                      alt={chapter.title}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${
                        unlocked ? '' : 'grayscale contrast-90 opacity-60'
                      }`}
                    />
                  ) : (
                    <span
                      className="w-full h-full block"
                      style={{
                        background: `linear-gradient(135deg, ${chapter.relicHex}, #263C5A)`,
                      }}
                    />
                  )}

                  {/* Scrim overlay with explicit state icon (never color alone) */}
                  {!unlocked && (
                    <span className="absolute inset-0 bg-[#181713]/45 flex items-center justify-center text-white">
                      <Icon name="lock" className="text-[18px] sm:text-[21px]" />
                    </span>
                  )}
                  {isComplete && (
                    <span className="absolute inset-0 bg-secondary/35 flex items-center justify-center text-white">
                      <Icon name="check" className="text-[22px] sm:text-[26px] drop-shadow" />
                    </span>
                  )}
                </span>

                {/* Compact node caption */}
                <span
                  className={`text-[10.5px] sm:text-[11.5px] font-semibold leading-tight whitespace-nowrap px-2 py-0.5 rounded-full transition-colors ${
                    isSelected
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-lowest/90 text-ink border border-outline-variant/60'
                  }`}
                >
                  Ch. {chapter.chapter}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Featured Selected Chapter Story Dossier */}
      <section className="grid grid-cols-1 lg:grid-cols-12 rounded-[20px] border border-outline-variant bg-surface-lowest overflow-hidden studio-shadow-sm items-stretch">
        <div className="lg:col-span-7 relative aspect-[16/9] lg:aspect-auto lg:min-h-[340px] bg-surface-low overflow-hidden">
          {selected.previewImage ? (
            <img
              src={selected.previewImage}
              alt={selected.chapter.title}
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover transition-transform duration-300 ${
                selected.unlocked ? '' : 'grayscale-[75%] opacity-75'
              }`}
            />
          ) : (
            <div
              className="w-full h-full"
              style={{
                background: `linear-gradient(135deg, ${selected.chapter.relicHex}, #1F2D3A)`,
              }}
            />
          )}

          {!selected.unlocked && (
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/35 to-black/20 flex flex-col items-center justify-center gap-2 p-6 text-center text-white">
              <div className="w-12 h-12 rounded-full bg-white/15 backdrop-blur-sm border border-white/30 flex items-center justify-center">
                <Icon name="lock" className="text-[24px]" />
              </div>
              <p className="text-[14px] font-semibold">
                Chapter {selected.chapter.chapter} is Locked
              </p>
              <p className="text-[12.5px] text-white/85 max-w-xs">
                Complete Chapter {selected.lockedByChapter?.chapter}:{' '}
                {selected.lockedByChapter?.title} to reveal this realm.
              </p>
            </div>
          )}

          {selected.isComplete && (
            <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/70 to-transparent flex items-end justify-between px-5 pb-4 text-white">
              <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
                <Icon name="verified" filled className="text-[18px]" />
                Chapter Restored
              </span>
              <span className="font-mono text-[12px] tabular-nums opacity-90">100%</span>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 p-5 sm:p-7 flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-ink-muted">
              <span>Chapter {selected.chapter.chapter} of {entries.length}</span>
              <span aria-hidden="true">·</span>
              <span>{selected.chapter.realmName}</span>
              <span aria-hidden="true">·</span>
              <span>{selected.chapter.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{selected.chapter.estimatedMinutes}</span>
            </div>

            <h2
              className="font-headline text-[24px] sm:text-[26px] font-semibold text-ink leading-tight"
              style={{ textWrap: 'balance' }}
            >
              {selected.chapter.title}
            </h2>

            <p className="text-[14.5px] text-ink-muted leading-relaxed">
              {selected.chapter.storyOpening}
            </p>

            {selected.isComplete && (
              <div className="pt-3 border-t border-outline-variant/70 flex flex-col gap-1">
                <span className="text-[12px] font-semibold text-secondary">
                  Story Epilogue Unlocked
                </span>
                <p className="text-[13.5px] text-ink leading-relaxed italic">
                  {selected.chapter.storyCompletion}
                </p>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-4 pt-3 border-t border-outline-variant/70">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-6 h-6 rounded-full border border-outline-variant shrink-0 ${
                    selected.isComplete ? '' : 'opacity-45 grayscale'
                  }`}
                  style={{ backgroundColor: selected.chapter.relicHex }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span className="block text-[11px] font-medium text-ink-muted">
                    {selected.isComplete ? 'Pigment Restored' : 'Pigment Relic'}
                  </span>
                  <span className="block text-[13px] font-semibold text-ink truncate">
                    {selected.chapter.relicName}
                  </span>
                </div>
              </div>

              {selected.unlocked && !selected.isComplete && selected.painted > 0 && (
                <span className="font-mono text-[12px] font-semibold text-secondary tabular-nums shrink-0">
                  {selected.pct}% painted
                </span>
              )}
            </div>

            {selected.unlocked ? (
              <button
                type="button"
                onClick={() => onOpenScene(selected.chapter.sceneId)}
                className="w-full h-11 rounded-[12px] bg-primary text-on-primary text-[14px] font-semibold hover:bg-primary-container transition-colors inline-flex items-center justify-center gap-2"
              >
                <Icon
                  name={selected.isComplete ? 'visibility' : 'brush'}
                  className="text-[18px]"
                />
                <span>
                  {selected.isComplete
                    ? 'Open Completed Chapter'
                    : selected.painted > 0
                      ? `Continue Painting (${selected.pct}%)`
                      : `Paint Chapter ${selected.chapter.chapter}`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (selected.lockedByChapter) {
                    setSelectedNum(selected.lockedByChapter.chapter);
                  }
                }}
                className="w-full h-11 rounded-[12px] bg-surface-high text-ink border border-outline-variant text-[13.5px] font-semibold hover:bg-surface transition-colors inline-flex items-center justify-center gap-2"
              >
                <Icon name="lock" className="text-[17px]" />
                <span>
                  Go to Chapter {selected.lockedByChapter?.chapter} First
                </span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Complete 6-Chapter Chronicle Grid */}
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-headline text-[21px] font-semibold text-ink">
            All Chapters
          </h2>
          <span className="text-[12.5px] text-ink-muted tabular-nums">
            Complete each realm in order to unlock the next
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5 items-stretch">
          {entries.map((entry) => {
            const { chapter, unlocked, isComplete } = entry;
            const isSelected = selected.chapter.chapter === chapter.chapter;
            return (
              <article
                key={chapter.sceneId}
                onClick={() => {
                  setSelectedNum(chapter.chapter);
                  if (unlocked) onOpenScene(chapter.sceneId);
                }}
                className={`group flex flex-col rounded-[16px] overflow-hidden border bg-surface-lowest cursor-pointer transition-colors studio-shadow-sm ${
                  isSelected
                    ? 'border-primary'
                    : 'border-outline-variant hover:border-primary/60'
                }`}
              >
                <div className="relative aspect-[16/10] bg-surface-low overflow-hidden">
                  {entry.previewImage && (
                    <img
                      src={entry.previewImage}
                      alt={chapter.title}
                      referrerPolicy="no-referrer"
                      decoding="async"
                      className={`w-full h-full object-cover transition-transform duration-300 ${
                        unlocked ? 'group-hover:scale-105' : 'grayscale-[80%] opacity-65'
                      }`}
                    />
                  )}
                  {!unlocked && (
                    <div className="absolute inset-0 bg-[#181713]/40 flex items-center justify-center text-white">
                      <Icon name="lock" className="text-[28px] drop-shadow" />
                    </div>
                  )}
                </div>

                <div className="p-4 flex flex-col justify-between gap-3 flex-1">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-ink-muted">
                      <span>Ch. {chapter.chapter}</span>
                      <span aria-hidden="true">·</span>
                      <span>{chapter.difficulty}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{chapter.realmName}</span>
                    </div>
                    <h3 className="font-headline text-[17px] font-semibold text-ink leading-snug">
                      {chapter.title}
                    </h3>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/60">
                    <span className="text-[12px] font-medium text-ink-muted tabular-nums">
                      {isComplete
                        ? 'Completed'
                        : unlocked
                          ? entry.painted > 0
                            ? `${entry.pct}% painted`
                            : 'Unlocked'
                          : `Unlock after Ch. ${entry.lockedByChapter?.chapter}`}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedNum(chapter.chapter);
                        if (unlocked) onOpenScene(chapter.sceneId);
                      }}
                      className={`shrink-0 h-8 px-3.5 rounded-full text-[12px] font-semibold transition-colors whitespace-nowrap ${
                        !unlocked
                          ? 'bg-surface-high text-ink-muted border border-outline-variant'
                          : isComplete
                            ? 'bg-secondary-container text-on-secondary-container'
                            : 'bg-primary text-on-primary hover:bg-primary-container'
                      }`}
                    >
                      {!unlocked ? 'Locked' : isComplete ? 'View' : entry.painted > 0 ? 'Continue' : 'Paint'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { AppView, BadgeCategory, BadgeStatus, SceneId } from '../types';
import { Icon } from './Icon';

interface BadgesViewProps {
  badges: BadgeStatus[];
  streakDays: number;
  onNavigate: (view: AppView, sceneId?: SceneId) => void;
}

const FILTERS: { id: 'all' | BadgeCategory; label: string }[] = [
  { id: 'all', label: 'All Badges' },
  { id: 'maps', label: 'Maps & Atlases' },
  { id: 'nature', label: 'Nature & Wildlife' },
  { id: 'festives', label: 'Festives' },
  { id: 'alphabets', label: 'Number Mastery' },
];

const MATERIAL_ICON_MAP: Record<BadgeStatus['icon'], string> = {
  explore: 'explore',
  map: 'map',
  forest: 'forest',
  celebration: 'celebration',
  waves: 'water',
  spellcheck: 'spellcheck',
  paw: 'pets',
  award: 'workspace_premium',
};

export function BadgesView({ badges, streakDays, onNavigate }: BadgesViewProps) {
  const [filter, setFilter] = useState<'all' | BadgeCategory>('all');
  const [selected, setSelected] = useState<BadgeStatus | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const visible = badges.filter((b) => filter === 'all' || b.category === filter);
  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const nextLocked = badges.filter((b) => !b.unlocked).sort((a, b) => b.pct - a.pct)[0];

  return (
    <div className="flex flex-col gap-6">
      {/* Exact Stitch Trophy Summary Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-surface-lowest border border-outline-variant rounded-[16px] studio-shadow p-6 items-center">
        <div className="lg:col-span-7 flex flex-col gap-1">
          <span className="text-[12px] font-semibold text-secondary tracking-[0.2px]">
            STUDIO MILESTONES &amp; REWARDS
          </span>
          <h1 className="font-headline text-[28px] font-semibold text-ink leading-tight">
            Badges &amp; Achievements
          </h1>
          <p className="text-[14px] text-ink-muted max-w-prose">
            Earn collectible studio seals by completing Paint-by-Numbers maps, seasonal lantern scenes, wildlife studies, and daily atlas streaks.
          </p>
        </div>

        <div className="lg:col-span-5 grid grid-cols-3 gap-4">
          <div className="p-4 rounded-[12px] bg-surface-low border border-outline-variant flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-ink-muted">Unlocked</span>
            <span className="font-headline text-[22px] font-semibold text-ink tabular-nums">
              {unlockedCount} / {badges.length}
            </span>
          </div>
          <div className="p-4 rounded-[12px] bg-surface-low border border-outline-variant flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-ink-muted">Active Streak</span>
            <span className="font-headline text-[22px] font-semibold text-secondary tabular-nums">
              {streakDays} Days
            </span>
          </div>
          <div className="p-4 rounded-[12px] bg-surface-low border border-outline-variant flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-ink-muted">Next Seal</span>
            <span className="font-headline text-[22px] font-semibold text-primary tabular-nums">
              {nextLocked ? `${nextLocked.pct}%` : '100%'}
            </span>
          </div>
        </div>
      </section>

      {/* Exact Stitch Filter Bar */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div role="tablist" aria-label="Filter badges by category" className="flex flex-wrap items-center gap-2">
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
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
          Showing {visible.length} of {badges.length} badges
        </span>
      </section>

      {/* Exact Stitch 4-Column Badge Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
        {visible.map((badge) => (
          <button
            key={badge.id}
            type="button"
            onClick={() => setSelected(badge)}
            className={`text-left h-full flex flex-col justify-between gap-4 p-6 rounded-[16px] bg-surface-lowest border border-outline-variant studio-shadow transition-colors ${
              badge.unlocked ? 'hover:border-secondary' : 'hover:border-primary'
            }`}
          >
            <div className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-2">
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                    badge.unlocked
                      ? 'bg-secondary-container text-on-secondary-container'
                      : 'bg-surface text-primary border border-outline-variant'
                  }`}
                >
                  <Icon
                    name={MATERIAL_ICON_MAP[badge.icon]}
                    filled={badge.unlocked}
                    className="text-[24px]"
                  />
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[12px] font-semibold tabular-nums ${
                    badge.unlocked
                      ? 'bg-secondary-container text-on-secondary-container'
                      : badge.progress > 0
                        ? 'bg-surface text-primary'
                        : 'bg-surface text-ink-muted'
                  }`}
                >
                  {badge.unlocked ? 'Unlocked' : badge.progress > 0 ? 'In Progress' : `${badge.pct}%`}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <h2 className="font-headline text-[18px] font-semibold text-ink">{badge.title}</h2>
                <p className="text-[14px] text-ink-muted">{badge.description}</p>
              </div>
            </div>

            {badge.unlocked ? (
              <span className="font-mono text-[12px] text-secondary tabular-nums">
                Earned {badge.earnedDate ?? 'Today'}
              </span>
            ) : (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between font-mono text-[12px] text-ink-muted tabular-nums">
                  <span>
                    {badge.progress} / {badge.total}
                  </span>
                  <span>{badge.pct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      badge.progress > 0 ? 'bg-primary' : 'bg-tertiary'
                    }`}
                    style={{ width: `${badge.pct}%` }}
                  />
                </div>
              </div>
            )}
          </button>
        ))}
      </section>

      {/* Exact Stitch Badge Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-ink/40"
          onClick={() => setSelected(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-badge-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-surface-lowest border border-outline-variant rounded-[16px] studio-shadow p-6 flex flex-col gap-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${
                    selected.unlocked
                      ? 'bg-secondary-container text-on-secondary-container'
                      : 'bg-surface text-primary border border-outline-variant'
                  }`}
                >
                  <Icon
                    name={MATERIAL_ICON_MAP[selected.icon]}
                    filled={selected.unlocked}
                    className="text-[24px]"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-[12px] font-semibold text-secondary">
                    {selected.unlocked ? 'Unlocked' : 'In Progress'} · {selected.categoryLabel}
                  </span>
                  <h3 id="modal-badge-title" className="font-headline text-[22px] font-semibold text-ink">
                    {selected.title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close badge details"
                onClick={() => setSelected(null)}
                className="w-9 h-9 rounded-full bg-surface text-ink-muted hover:bg-surface-high flex items-center justify-center"
              >
                <Icon name="close" className="text-[18px]" />
              </button>
            </div>

            <p className="text-[14px] text-ink-muted">{selected.detailDescription}</p>

            <div className="p-4 rounded-[12px] bg-surface-low border border-outline-variant flex items-center justify-between">
              <span className="text-[12px] font-semibold text-ink-muted">Milestone Status</span>
              <span className="font-mono text-[12px] text-ink tabular-nums">
                {selected.unlocked
                  ? `Earned ${selected.earnedDate ?? 'Today'}`
                  : `${selected.progress} / ${selected.total} · ${selected.pct}%`}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="px-4 h-10 rounded-[12px] bg-surface text-ink text-[14px] font-semibold hover:bg-surface-high"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const view = selected.targetView;
                  const sceneId = selected.targetSceneId;
                  setSelected(null);
                  onNavigate(view, sceneId);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-5 h-10 rounded-[12px] bg-primary text-on-primary text-[14px] font-semibold hover:bg-primary-container"
              >
                <Icon name="brush" className="text-[18px]" />
                <span>{selected.ctaLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

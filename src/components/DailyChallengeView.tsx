import { useEffect, useMemo, useState } from 'react';
import { DailyTaskDoc, LetterCode, PersistedStudioState, SceneId } from '../types';
import { ALL_LETTERS, MAX_PALETTE_COLORS, letterToIndex, letterToNumber } from '../data/palettes';
import { computeLetterMastery } from '../data/badges';
import { build50DaySchedule, formatDateKeyLabel, getTodayDateKey } from '../data/dailySchedule';
import { getAllScenes, getResolvedSceneStats, getSceneById } from '../data/scenes';
import { Icon } from './Icon';
import { PaginationBar } from './PaginationBar';

const UPCOMING_PAGE_SIZE = 6;

interface DailyChallengeViewProps {
  state: PersistedStudioState;
  dailyTasks: DailyTaskDoc[];
  onStartChallenge: (sceneId: SceneId) => void;
}

function getTimeLeftUntilMidnight(): string {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diffMs = Math.max(0, midnight.getTime() - now.getTime());
  const hours = Math.floor(diffMs / 3_600_000);
  const mins = Math.floor((diffMs % 3_600_000) / 60_000);
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

export function DailyChallengeView({
  state,
  dailyTasks,
  onStartChallenge,
}: DailyChallengeViewProps) {
  const [timeLeft, setTimeLeft] = useState<string>(() => getTimeLeftUntilMidnight());
  const [upcomingPage, setUpcomingPage] = useState(1);

  useEffect(() => {
    const id = window.setInterval(() => setTimeLeft(getTimeLeftUntilMidnight()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const todayKey = getTodayDateKey();

  // Merge cloud database tasks with built-in 50-day fallback so Daily Challenge is never blank
  const resolvedSchedule = useMemo(() => {
    if (dailyTasks.length > 0) {
      return [...dailyTasks].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    }
    return build50DaySchedule(todayKey);
  }, [dailyTasks, todayKey]);

  const todayTask = useMemo(() => {
    return (
      resolvedSchedule.find((t) => t.dateKey === todayKey) ??
      resolvedSchedule[0]
    );
  }, [resolvedSchedule, todayKey]);

  const upcomingTasks = useMemo(() => {
    return resolvedSchedule.filter((t) => t.dateKey > todayKey);
  }, [resolvedSchedule, todayKey]);

  const upcomingTotalPages = Math.max(1, Math.ceil(upcomingTasks.length / UPCOMING_PAGE_SIZE));
  const safeUpcomingPage = Math.min(upcomingPage, upcomingTotalPages);
  const pagedUpcomingTasks = useMemo(() => {
    const start = (safeUpcomingPage - 1) * UPCOMING_PAGE_SIZE;
    return upcomingTasks.slice(start, start + UPCOMING_PAGE_SIZE);
  }, [upcomingTasks, safeUpcomingPage]);

  const challengeScene = getSceneById(todayTask.sceneId);
  const challengeStats = getResolvedSceneStats(challengeScene, state.scenes[challengeScene.id]);
  const mastery = computeLetterMastery(state);
  const masteredCount = ALL_LETTERS.filter((l) => mastery[l].painted > 0).length;

  const todayLabel = formatDateKeyLabel(todayKey);

  const handleOpenLetterScene = (letter: LetterCode) => {
    const num = letterToIndex(letter);
    const hasLetter = (range: string) => {
      const numMatch = range.match(/(\d+)\s*[–-]\s*(\d+)/);
      if (numMatch) {
        return num >= parseInt(numMatch[1], 10) && num <= parseInt(numMatch[2], 10);
      }
      const m = range.toUpperCase().match(/([A-Z])\s*[–-]\s*([A-Z])/);
      if (!m) return true;
      const start = m[1].charCodeAt(0) - 64;
      const end = m[2].charCodeAt(0) - 64;
      return num >= start && num <= (end >= 26 ? MAX_PALETTE_COLORS : end);
    };
    const pool = getAllScenes();
    const incomplete = pool.find(
      (s) => hasLetter(s.letterRange) && !getResolvedSceneStats(s, state.scenes[s.id]).isComplete
    );
    const anyScene = pool.find((s) => hasLetter(s.letterRange));
    onStartChallenge((incomplete ?? anyScene ?? challengeScene).id);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Today's Featured Daily Task Card */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 bg-surface-lowest border border-outline-variant rounded-[16px] studio-shadow p-4 sm:p-6 items-center">
        <div className="lg:col-span-7 relative aspect-[16/10] rounded-[12px] overflow-hidden border border-outline-variant bg-surface-low">
          {challengeScene.previewImage && (
            <img
              src={challengeScene.previewImage}
              alt={todayTask.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          <span className="absolute top-3 left-3 px-3.5 py-1 rounded-full bg-surface-lowest/95 border border-outline-variant text-ink text-[12px] font-semibold">
            Today · {todayLabel}
          </span>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-[12px] font-semibold text-secondary tracking-[0.2px]">
              {challengeScene.categoryLabel.toUpperCase()} · {todayTask.difficulty.toUpperCase()}
            </span>
            <h1 className="font-headline text-[26px] sm:text-[28px] font-semibold text-ink leading-tight">
              {todayTask.title}
            </h1>
            <p className="text-[14px] text-ink-muted">
              {todayTask.description}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="bg-surface-low border border-outline-variant rounded-[12px] p-3.5">
              <span className="text-[11.5px] font-semibold text-ink-muted block">Reward</span>
              <span className="text-[15px] font-semibold text-ink truncate block">{todayTask.rewardName}</span>
            </div>
            <div className="bg-surface-low border border-outline-variant rounded-[12px] p-3.5">
              <span className="text-[11.5px] font-semibold text-ink-muted block">Time Left</span>
              <span className="font-mono text-[15px] font-semibold text-primary tabular-nums">
                {timeLeft}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onStartChallenge(challengeScene.id)}
            className="inline-flex items-center justify-center gap-1.5 h-11 px-6 bg-primary text-on-primary rounded-[12px] text-[14px] font-semibold hover:bg-primary-container transition-colors"
          >
            <Icon name="brush" className="text-[18px]" />
            <span>
              {challengeStats.isComplete
                ? 'View Completed Task'
                : challengeStats.painted > 0
                  ? `Continue (${challengeStats.pct}%)`
                  : "Paint Today's Task"}
            </span>
          </button>
        </div>
      </section>

      {/* Upcoming Tasks Preview */}
      {upcomingTasks.length > 0 && (
        <section className="bg-surface-lowest border border-outline-variant rounded-[16px] p-4 sm:p-5 flex flex-col gap-3 studio-shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-headline text-[19px] font-semibold text-ink">
              Coming Up Next
            </h2>
            <PaginationBar
              compact
              currentPage={safeUpcomingPage}
              totalItems={upcomingTasks.length}
              pageSize={UPCOMING_PAGE_SIZE}
              onPageChange={setUpcomingPage}
              itemLabel="days"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {pagedUpcomingTasks.map((t) => {
              const sc = getSceneById(t.sceneId);
              return (
                <button
                  key={t.dateKey}
                  type="button"
                  onClick={() => onStartChallenge(sc.id)}
                  className="text-left flex flex-col rounded-[12px] overflow-hidden bg-surface-low border border-outline-variant hover:border-primary transition-colors"
                >
                  <div className="aspect-[16/10] bg-surface overflow-hidden">
                    {sc.previewImage && (
                      <img
                        src={sc.previewImage}
                        alt={t.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <div className="p-2 flex flex-col gap-0.5">
                    <span className="font-mono text-[10.5px] font-semibold text-secondary">
                      {formatDateKeyLabel(t.dateKey)}
                    </span>
                    <span className="text-[12px] font-semibold text-ink truncate">
                      {t.title}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Number Mastery Progress (1–60) */}
      <section className="bg-surface-lowest border border-outline-variant rounded-[16px] p-4 sm:p-6 flex flex-col gap-4 studio-shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-headline text-[20px] font-semibold text-ink">
            Number Mastery (1–{MAX_PALETTE_COLORS})
          </h2>
          <span className="font-mono text-[12px] text-secondary tabular-nums">
            {masteredCount} / {ALL_LETTERS.length} Used
          </span>
        </div>
        <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-10 lg:grid-cols-12 gap-2">
          {ALL_LETTERS.map((letter) => {
            const info = mastery[letter];
            const done = info.done;
            const started = info.painted > 0;
            return (
              <button
                key={letter}
                type="button"
                onClick={() => handleOpenLetterScene(letter)}
                className={`flex flex-col items-center gap-1 p-2 rounded-[12px] border transition-transform hover:scale-105 ${
                  started
                    ? 'bg-secondary-container text-on-secondary-container border-secondary'
                    : 'bg-surface-low text-ink-muted border-outline-variant'
                }`}
              >
                <span className="font-headline text-[20px] font-semibold leading-tight">
                  {letterToNumber(letter)}
                </span>
                <span className="text-[10.5px] font-semibold tabular-nums whitespace-nowrap">
                  {done ? 'Done' : started ? `${info.painted}` : `${info.total} maps`}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { DailyTaskDoc, LetterCode, PersistedStudioState, SceneId } from '../types';
import {
  ALL_LETTERS,
  MAX_PALETTE_COLORS,
  formatRangeAsNumbers,
  letterToIndex,
  letterToNumber,
} from '../data/palettes';
import { computeLetterMastery, getSceneNumberRange } from '../data/badges';
import {
  getCurrentDailyDayNumber,
  getOrInitDailyStartDateKey,
  getTodayDateKey,
  resolveDailySchedule,
} from '../data/dailySchedule';
import {
  computeCategoryUnlockMap,
  getAllScenes,
  getResolvedSceneStats,
  getSceneById,
  getSceneDifficulty,
  sortScenesByDifficulty,
} from '../data/scenes';
import { Icon } from './Icon';
import { PaginationBar } from './PaginationBar';

const SCHEDULE_PAGE_SIZE = 6;

type MasteryFilter = 'all' | 'starter' | 'core' | 'advanced' | 'unused';

const MASTERY_FILTERS: { id: MasteryFilter; label: string }[] = [
  { id: 'all', label: `All (1–${MAX_PALETTE_COLORS})` },
  { id: 'starter', label: 'Starter (1–22)' },
  { id: 'core', label: 'Core (23–30)' },
  { id: 'advanced', label: 'Advanced (31–60)' },
  { id: 'unused', label: 'Unused' },
];

interface DailyChallengeViewProps {
  state: PersistedStudioState;
  dailyTasks: DailyTaskDoc[];
  onStartChallenge: (sceneId: SceneId, bypassLock?: boolean) => void;
  onLockedNotice?: (msg: string) => void;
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
  onLockedNotice,
}: DailyChallengeViewProps) {
  const [timeLeft, setTimeLeft] = useState<string>(() => getTimeLeftUntilMidnight());
  const [masteryFilter, setMasteryFilter] = useState<MasteryFilter>('all');

  useEffect(() => {
    const id = window.setInterval(() => setTimeLeft(getTimeLeftUntilMidnight()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const todayKey = getTodayDateKey();
  const startDateKey = useMemo(() => getOrInitDailyStartDateKey(), [todayKey]);
  const currentDay = getCurrentDailyDayNumber(startDateKey, todayKey);

  const allScenes = getAllScenes();
  const orderedScenes = useMemo(() => sortScenesByDifficulty(allScenes), [allScenes]);
  const unlockMap = useMemo(
    () => computeCategoryUnlockMap(allScenes, state.scenes),
    [allScenes, state.scenes]
  );

  // Personal 50-day track anchored to the user's download/first-open date (no calendar dates displayed)
  const scheduleEntries = useMemo(() => {
    const tasks = resolveDailySchedule(dailyTasks, startDateKey);
    return tasks.map((task, idx) => ({
      ...task,
      dayNumber: idx + 1,
    }));
  }, [dailyTasks, startDateKey]);

  const activeIndex =
    scheduleEntries.length > 0 ? (currentDay - 1) % scheduleEntries.length : 0;
  const activeDayNumber = Math.min(currentDay, scheduleEntries.length || 1);
  const todayTask = scheduleEntries[activeIndex];

  const [schedulePage, setSchedulePage] = useState<number>(() =>
    Math.max(1, Math.ceil(activeDayNumber / SCHEDULE_PAGE_SIZE))
  );

  const scheduleTotalPages = Math.max(
    1,
    Math.ceil(scheduleEntries.length / SCHEDULE_PAGE_SIZE)
  );
  const safeSchedulePage = Math.min(schedulePage, scheduleTotalPages);
  const pagedSchedule = useMemo(() => {
    const start = (safeSchedulePage - 1) * SCHEDULE_PAGE_SIZE;
    return scheduleEntries.slice(start, start + SCHEDULE_PAGE_SIZE);
  }, [scheduleEntries, safeSchedulePage]);

  const unlockedDaysCount = Math.min(currentDay, scheduleEntries.length);

  const challengeScene = getSceneById(todayTask.sceneId);
  const challengeDifficulty = getSceneDifficulty(challengeScene);
  const challengeStats = getResolvedSceneStats(challengeScene, state.scenes[challengeScene.id]);
  const hasBuiltInDuo =
    challengeDifficulty === 'Hard' ||
    challengeDifficulty === 'Master' ||
    challengeStats.total >= 480;

  const mastery = useMemo(() => computeLetterMastery(state), [state]);
  const masteredCount = useMemo(
    () => ALL_LETTERS.filter((l) => mastery[l].painted > 0).length,
    [mastery]
  );
  const completedNumbersCount = useMemo(
    () => ALL_LETTERS.filter((l) => mastery[l].done).length,
    [mastery]
  );
  const masteryPct = Math.round((masteredCount / ALL_LETTERS.length) * 100);

  const visibleLetters = useMemo(() => {
    return ALL_LETTERS.filter((letter) => {
      const idx = letterToIndex(letter);
      if (masteryFilter === 'starter') return idx >= 1 && idx <= 22;
      if (masteryFilter === 'core') return idx >= 23 && idx <= 30;
      if (masteryFilter === 'advanced') return idx >= 31 && idx <= MAX_PALETTE_COLORS;
      if (masteryFilter === 'unused') return mastery[letter].painted === 0;
      return true;
    });
  }, [mastery, masteryFilter]);

  const handleOpenLetterScene = (letter: LetterCode) => {
    const num = letterToIndex(letter);
    const matchingScenes = orderedScenes.filter((s) => {
      if (s.category === 'adventure') {
        const advUnlock = unlockMap.get(s.id);
        if (!advUnlock?.unlocked) return false;
      }
      const range = getSceneNumberRange(s.letterRange);
      return num >= range.start && num <= range.end;
    });

    const unlockedIncomplete = matchingScenes.find(
      (s) =>
        (unlockMap.get(s.id)?.unlocked ?? true) &&
        !getResolvedSceneStats(s, state.scenes[s.id]).isComplete
    );
    const unlockedAny = matchingScenes.find((s) => unlockMap.get(s.id)?.unlocked ?? true);
    const fallback = matchingScenes[0] ?? challengeScene;
    onStartChallenge((unlockedIncomplete ?? unlockedAny ?? fallback).id);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Featured Active Daily Challenge Card (Day X — no calendar dates) */}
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
            Day {currentDay}
          </span>
          {challengeStats.isComplete && (
            <span className="absolute top-3 right-3 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-secondary text-on-secondary text-[12px] font-semibold shadow-xs">
              <Icon name="verified" filled className="text-[15px]" />
              Completed
            </span>
          )}
        </div>

        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-secondary tracking-[0.2px]">
              {challengeScene.categoryLabel.toUpperCase()} · {challengeDifficulty.toUpperCase()} ·{' '}
              COLORS {formatRangeAsNumbers(challengeScene.letterRange)}
            </span>
            <h1 className="font-headline text-[26px] sm:text-[28px] font-semibold text-ink leading-tight">
              {todayTask.title}
            </h1>
            <p className="text-[14px] text-ink-muted">{todayTask.description}</p>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] font-medium text-ink-muted pt-0.5 tabular-nums">
              <span>{challengeStats.total} sections</span>
              <span aria-hidden="true">·</span>
              <span>{challengeStats.pct}% painted</span>
              {hasBuiltInDuo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-primary font-semibold">Built-in Duo swatches</span>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="bg-surface-low border border-outline-variant rounded-[12px] p-3">
              <span className="text-[11px] font-semibold text-ink-muted block">Reward</span>
              <span className="text-[13.5px] font-semibold text-ink truncate block">
                {todayTask.rewardName}
              </span>
            </div>
            <div className="bg-surface-low border border-outline-variant rounded-[12px] p-3">
              <span className="text-[11px] font-semibold text-ink-muted block">Unlocked</span>
              <span className="font-mono text-[14px] font-semibold text-secondary tabular-nums">
                {unlockedDaysCount} / {scheduleEntries.length}
              </span>
            </div>
            <div className="bg-surface-low border border-outline-variant rounded-[12px] p-3">
              <span className="text-[11px] font-semibold text-ink-muted block">Next Day In</span>
              <span className="font-mono text-[14px] font-semibold text-primary tabular-nums">
                {timeLeft}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onStartChallenge(challengeScene.id, true)}
            className="inline-flex items-center justify-center gap-1.5 h-11 px-6 bg-primary text-on-primary rounded-[12px] text-[14px] font-semibold hover:bg-primary-container transition-colors"
          >
            <Icon name={challengeStats.isComplete ? 'visibility' : 'brush'} className="text-[18px]" />
            <span>
              {challengeStats.isComplete
                ? `View Day ${currentDay}`
                : challengeStats.painted > 0
                  ? `Continue Day ${currentDay} (${challengeStats.pct}%)`
                  : `Play Day ${currentDay}`}
            </span>
          </button>
        </div>
      </section>

      {/* Personal Day-by-Day Track (Day 1 starts on download day; unlocks 1 new day daily) */}
      {scheduleEntries.length > 0 && (
        <section className="bg-surface-lowest border border-outline-variant rounded-[16px] p-4 sm:p-5 flex flex-col gap-3 studio-shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-[19px] font-semibold text-ink">
                Daily Track · Day 1 to {scheduleEntries.length}
              </h2>
              <p className="text-[12px] text-ink-muted">
                Exclusive Daily Challenge paintings separate from all other packs. Starts at Day 1 when you get the app and unlocks one new day daily.
              </p>
            </div>
            <PaginationBar
              compact
              currentPage={safeSchedulePage}
              totalItems={scheduleEntries.length}
              pageSize={SCHEDULE_PAGE_SIZE}
              onPageChange={setSchedulePage}
              itemLabel="days"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {pagedSchedule.map((entry) => {
              const sc = getSceneById(entry.sceneId);
              const scStats = getResolvedSceneStats(sc, state.scenes[sc.id]);
              const dayUnlocked = entry.dayNumber <= currentDay;
              const isTodaySlot = entry.dayNumber === activeDayNumber;
              const daysUntil = Math.max(1, entry.dayNumber - currentDay);
              const unlockLabel =
                daysUntil === 1 ? 'Unlocks tomorrow' : `Unlocks in ${daysUntil} days`;

              return (
                <button
                  key={`day-${entry.dayNumber}`}
                  type="button"
                  onClick={() => {
                    if (!dayUnlocked) {
                      onLockedNotice?.(
                        `Day ${entry.dayNumber} unlocks ${daysUntil === 1 ? 'tomorrow' : `in ${daysUntil} days`} — check back daily!`
                      );
                      return;
                    }
                    onStartChallenge(sc.id, true);
                  }}
                  className={`text-left flex flex-col rounded-[12px] overflow-hidden bg-surface-low border transition-colors group ${
                    isTodaySlot
                      ? 'border-primary ring-2 ring-primary/20'
                      : dayUnlocked
                        ? 'border-outline-variant hover:border-primary'
                        : 'border-outline-variant/75 opacity-85'
                  }`}
                >
                  <div className="relative aspect-[16/10] bg-surface overflow-hidden">
                    {sc.previewImage && (
                      <img
                        src={sc.previewImage}
                        alt={`Day ${entry.dayNumber}: ${entry.title}`}
                        referrerPolicy="no-referrer"
                        className={`w-full h-full object-cover transition-transform duration-200 ${
                          dayUnlocked ? 'group-hover:scale-105' : 'grayscale-[85%] opacity-55'
                        }`}
                      />
                    )}
                    {dayUnlocked && scStats.isComplete && (
                      <span
                        title="Completed"
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-secondary text-on-secondary flex items-center justify-center shadow-xs"
                      >
                        <Icon name="check" className="text-[14px]" />
                      </span>
                    )}
                    {!dayUnlocked && (
                      <div className="absolute inset-0 bg-[#181713]/45 flex items-center justify-center text-white">
                        <Icon name="lock" className="text-[20px]" />
                      </div>
                    )}
                  </div>
                  <div className="p-2 flex flex-col gap-0.5">
                    <span
                      className={`font-mono text-[10.5px] font-semibold ${
                        isTodaySlot ? 'text-primary' : dayUnlocked ? 'text-secondary' : 'text-ink-muted'
                      }`}
                    >
                      {isTodaySlot ? `Day ${entry.dayNumber} · Now` : `Day ${entry.dayNumber}`}
                    </span>
                    <span className="text-[12px] font-semibold text-ink truncate">
                      {dayUnlocked ? entry.title : 'Locked Challenge'}
                    </span>
                    <span className="text-[10.5px] text-ink-muted truncate">
                      {!dayUnlocked
                        ? unlockLabel
                        : scStats.isComplete
                          ? 'Completed'
                          : scStats.painted > 0
                            ? `${scStats.pct}% painted`
                            : `${getSceneDifficulty(sc)} · ${formatRangeAsNumbers(sc.letterRange)}`}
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
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="font-headline text-[20px] font-semibold text-ink">
              Number Mastery (1–{MAX_PALETTE_COLORS})
            </h2>
            <p className="text-[12.5px] text-ink-muted">
              Tracks every shade number across exact-photo and palette paintings. Tap any number to jump into an open map.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0 font-mono text-[12px] tabular-nums">
            <span className="text-secondary font-semibold">
              {masteredCount} / {ALL_LETTERS.length} Used ({masteryPct}%)
            </span>
            {completedNumbersCount > 0 && (
              <span className="text-ink-muted">
                · {completedNumbersCount} Mastered
              </span>
            )}
          </div>
        </div>

        <div className="h-2 w-full rounded-full bg-surface-high overflow-hidden">
          <div
            className="h-full rounded-full bg-secondary transition-all duration-300"
            style={{ width: `${masteryPct}%` }}
          />
        </div>

        <div
          role="tablist"
          aria-label="Filter number mastery range"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        >
          {MASTERY_FILTERS.map((f) => {
            const active = masteryFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMasteryFilter(f.id)}
                className={`shrink-0 px-3 py-1 rounded-full text-[12px] font-semibold border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface-low text-ink-muted border-outline-variant hover:bg-surface hover:text-ink'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {visibleLetters.length === 0 ? (
          <div className="p-6 rounded-[12px] bg-surface-low border border-outline-variant text-center text-[13.5px] font-medium text-secondary">
            Every pigment number in this view has been used!
          </div>
        ) : (
          <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-10 lg:grid-cols-12 gap-2">
            {visibleLetters.map((letter) => {
              const info = mastery[letter];
              const done = info.done;
              const started = info.painted > 0;
              return (
                <button
                  key={letter}
                  type="button"
                  onClick={() => handleOpenLetterScene(letter)}
                  title={`Number ${letterToNumber(letter)} — ${
                    done
                      ? 'All maps completed'
                      : started
                        ? `Painted ${info.painted}× across ${info.total} maps`
                        : `Available in ${info.total} maps`
                  }`}
                  className={`flex flex-col items-center gap-1 p-2 rounded-[12px] border transition-transform hover:scale-105 ${
                    done
                      ? 'bg-secondary text-on-secondary border-secondary'
                      : started
                        ? 'bg-secondary-container text-on-secondary-container border-secondary/60'
                        : 'bg-surface-low text-ink-muted border-outline-variant hover:border-primary/60'
                  }`}
                >
                  <span className="font-headline text-[20px] font-semibold leading-tight tabular-nums">
                    {letterToNumber(letter)}
                  </span>
                  <span className="text-[10px] font-semibold tabular-nums whitespace-nowrap">
                    {done ? 'Done' : started ? `${info.painted}×` : `${info.total} maps`}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

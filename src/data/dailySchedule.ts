import { DailyTaskDoc } from '../types';
import { DAILY_SCENES } from './dailyScenes';
import { getSceneDifficulty } from './scenes';

const REWARDS = [
  'Golden Compass',
  'Ocean Pearl',
  'Starlight Seal',
  'Prism Crest',
  'Botanical Laurel',
  'Aurora Ribbon',
  'Emerald Stamp',
  'Sapphire Crown',
  'Atlas Medallion',
  'Coral Emblem',
  'Amber Lantern',
  'Crystal Token',
  'Twilight Star',
  'Velvet Brush',
  'Horizon Seal',
];

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatDateKeyLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Generates the dedicated Daily Challenge schedule strictly from exclusive DAILY_SCENES
 * (Day 1, Day 2, ... — never reusing Gallery, Map Designs, or Story Adventure artworks).
 */
export function build50DaySchedule(startDateKey: string = getTodayDateKey()): DailyTaskDoc[] {
  return DAILY_SCENES.map((scene, i) => {
    const dayNum = i + 1;
    const dateKey = addDaysToDateKey(startDateKey, i);
    const difficulty = getSceneDifficulty(scene);
    const rewardName = REWARDS[i % REWARDS.length];

    return {
      dateKey,
      sceneId: scene.id,
      title: scene.title.slice(0, 100),
      description: `Day ${dayNum} exclusive painting (${difficulty}, colors ${scene.letterRange}). Finish it to earn the ${rewardName} seal.`.slice(0, 280),
      rewardName,
      difficulty,
    };
  });
}

const DAILY_START_STORAGE_KEY = 'colorquest_daily_start_date_v1';

export function daysBetweenDateKeys(fromKey: string, toKey: string): number {
  const [y1, m1, d1] = fromKey.split('-').map(Number);
  const [y2, m2, d2] = toKey.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.floor((t2 - t1) / 86_400_000);
}

/**
 * Returns the dateKey when this user first opened/downloaded the app.
 * Automatically persists it in localStorage so Day 1 always starts on install day.
 */
export function getOrInitDailyStartDateKey(): string {
  const todayKey = getTodayDateKey();
  try {
    const saved = window.localStorage.getItem(DAILY_START_STORAGE_KEY);
    if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved)) {
      if (daysBetweenDateKeys(saved, todayKey) >= 0) {
        return saved;
      }
    }
    window.localStorage.setItem(DAILY_START_STORAGE_KEY, todayKey);
  } catch {
    // Ignore storage quota/privacy mode errors and fall back to today
  }
  return todayKey;
}

/** 1-based day count since the user downloaded/opened the app (Day 1, Day 2, Day 3...). */
export function getCurrentDailyDayNumber(
  startDateKey: string = getOrInitDailyStartDateKey(),
  todayKey: string = getTodayDateKey()
): number {
  return Math.max(1, daysBetweenDateKeys(startDateKey, todayKey) + 1);
}

/**
 * Resolve the user's exclusive Daily Challenge track anchored at their install dateKey.
 * Strictly serves dedicated DAILY_SCENES so Daily Challenge never reuses gallery artworks.
 */
export function resolveDailySchedule(
  cloudTasks: DailyTaskDoc[],
  startDateKey: string = getOrInitDailyStartDateKey()
): DailyTaskDoc[] {
  const base = build50DaySchedule(startDateKey);
  if (cloudTasks.length === 0) return base;

  const exclusiveIds = new Set(DAILY_SCENES.map((s) => s.id));
  const byDate = new Map<string, DailyTaskDoc>();
  for (const task of base) {
    byDate.set(task.dateKey, task);
  }
  for (const task of cloudTasks) {
    // Only allow cloud overrides that also point to exclusive daily challenge paintings
    if (byDate.has(task.dateKey) && exclusiveIds.has(task.sceneId)) {
      byDate.set(task.dateKey, task);
    }
  }
  return Array.from(byDate.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
}

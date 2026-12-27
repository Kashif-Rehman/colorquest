import { DailyTaskDoc, SceneDifficulty } from '../types';
import { SCENES } from './scenes';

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

const DIFFICULTIES: SceneDifficulty[] = ['Easy', 'Medium', 'Challenging', 'Hard', 'Master'];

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
 * Generates a curated 50-day rotating daily painting schedule starting at `startDateKey`.
 * Interleaves categories so users never get the same theme back-to-back.
 */
export function build50DaySchedule(startDateKey: string = getTodayDateKey()): DailyTaskDoc[] {
  // Group scenes by category and interleave round-robin for maximum variety
  const buckets = new Map<string, typeof SCENES>();
  for (const scene of SCENES) {
    const arr = buckets.get(scene.category) ?? [];
    arr.push(scene);
    buckets.set(scene.category, arr);
  }
  const orderedCategories = Array.from(buckets.keys());
  const interleaved: typeof SCENES = [];
  let round = 0;
  let added = true;
  while (added) {
    added = false;
    for (const cat of orderedCategories) {
      const arr = buckets.get(cat) ?? [];
      if (round < arr.length) {
        interleaved.push(arr[round]);
        added = true;
      }
    }
    round += 1;
  }

  const tasks: DailyTaskDoc[] = [];
  for (let i = 0; i < 50; i += 1) {
    const scene = interleaved[i % interleaved.length];
    const dateKey = addDaysToDateKey(startDateKey, i);
    const difficulty =
      scene.difficulty ?? DIFFICULTIES[Math.min(DIFFICULTIES.length - 1, (i % 4) + 1)];
    const rewardName = REWARDS[i % REWARDS.length];

    tasks.push({
      dateKey,
      sceneId: scene.id,
      title: scene.title.slice(0, 100),
      description: `Paint ${scene.title} from ${scene.categoryLabel} today to keep your streak alive and earn the ${rewardName} seal.`.slice(0, 280),
      rewardName,
      difficulty,
    });
  }
  return tasks;
}

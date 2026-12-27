import { BadgeStatus, LetterCode, PersistedStudioState } from '../types';
import { ALL_LETTERS, MAX_PALETTE_COLORS, PALETTES, letterToIndex } from './palettes';
import { SCENES, getResolvedSceneStats, getSceneById } from './scenes';

function sceneIncludesLetter(letterRange: string, letter: LetterCode): boolean {
  const num = letterToIndex(letter);
  const numMatch = letterRange.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (numMatch) {
    const start = parseInt(numMatch[1], 10);
    const end = parseInt(numMatch[2], 10);
    return num >= start && num <= end;
  }
  const match = letterRange.toUpperCase().match(/([A-Z])\s*[–-]\s*([A-Z])/);
  if (!match) return true;
  const start = match[1].charCodeAt(0) - 64;
  const end = match[2].charCodeAt(0) - 64;
  return num >= start && num <= (end >= 26 ? MAX_PALETTE_COLORS : end);
}

export function computeLetterMastery(state: PersistedStudioState) {
  const map: Record<LetterCode, { total: number; painted: number; left: number; done: boolean }> = {} as Record<
    LetterCode,
    { total: number; painted: number; left: number; done: boolean }
  >;

  // Recognize pigments from ALL 7 palettes so switching color schemes never drops mastery progress
  const hexToLetter = new Map<string, LetterCode>();
  PALETTES.forEach((p) => {
    p.swatches.forEach((sw) => {
      hexToLetter.set(sw.hex.trim().toUpperCase(), sw.letter);
    });
  });

  ALL_LETTERS.forEach((letter) => {
    let scenesWithLetter = 0;
    let scenesCompletedWithLetter = 0;
    let painted = 0;

    SCENES.forEach((scene) => {
      const includes =
        sceneIncludesLetter(scene.letterRange, letter) ||
        scene.regions.some((r) => r.letter === letter);
      if (!includes) return;
      scenesWithLetter += 1;

      const saved = state.scenes[scene.id];
      const stats = getResolvedSceneStats(scene, saved);
      if (stats.isComplete) scenesCompletedWithLetter += 1;

      const fills = saved?.fills ?? {};
      Object.values(fills).forEach((rawHex) => {
        const hex = rawHex?.trim().toUpperCase();
        if (hex && hexToLetter.get(hex) === letter) {
          painted += 1;
        }
      });
    });

    const total = scenesWithLetter;
    const left = Math.max(0, total - scenesCompletedWithLetter);
    const done = total > 0 && left === 0;
    map[letter] = { total, painted, left, done };
  });

  return map;
}

export function evaluateBadges(state: PersistedStudioState): BadgeStatus[] {
  const mapStats = getResolvedSceneStats(getSceneById('map'), state.scenes.map);
  const worldStats = getResolvedSceneStats(getSceneById('worldmap'), state.scenes.worldmap);
  const natureStats = getResolvedSceneStats(getSceneById('nature'), state.scenes.nature);
  const festivesStats = getResolvedSceneStats(getSceneById('festives'), state.scenes.festives);
  const animalsStats = getResolvedSceneStats(getSceneById('animals'), state.scenes.animals);
  const elephantStats = getResolvedSceneStats(getSceneById('elephant'), state.scenes.elephant);

  const mastery = computeLetterMastery(state);
  const aToMCount = ALL_LETTERS.slice(0, 13).filter((l) => mastery[l].painted > 0).length;
  const fullAZCount = ALL_LETTERS.slice(0, 26).filter((l) => mastery[l].painted > 0).length;
  const full60Count = ALL_LETTERS.filter((l) => mastery[l].painted > 0).length;

  return [
    {
      id: 'golden-compass',
      title: 'Golden Compass',
      category: 'maps',
      categoryLabel: 'Maps & Atlases',
      icon: 'explore',
      description: `Complete all ${worldStats.total} World Continents Atlas regions using numbered pigments.`,
      detailDescription: `Complete all ${worldStats.total} World Continents Atlas regions using numbered pigments to unlock this cartographer seal.`,
      unlocked: worldStats.isComplete,
      progress: worldStats.painted,
      total: worldStats.total,
      pct: worldStats.pct,
      earnedDate: worldStats.isComplete ? (state.scenes.worldmap?.savedAt ?? 'Today') : undefined,
      targetView: 'challenge',
      targetSceneId: 'worldmap',
      ctaLabel: worldStats.isComplete ? 'View Challenge' : 'Open Challenge',
    },
    {
      id: 'coastal-cartographer',
      title: 'Coastal Cartographer',
      category: 'maps',
      categoryLabel: 'Maps & Atlases',
      icon: 'map',
      description: 'Finish the Coastal Archipelago Map with every shoreline number filled.',
      detailDescription: 'Finished the Coastal Archipelago Map with every shoreline number filled cleanly.',
      unlocked: mapStats.isComplete,
      progress: mapStats.painted,
      total: mapStats.total,
      pct: mapStats.pct,
      earnedDate: mapStats.isComplete ? 'Dec 21' : undefined,
      targetView: 'studio',
      targetSceneId: 'map',
      ctaLabel: mapStats.isComplete ? 'Repaint in Studio' : 'Open in Studio',
    },
    {
      id: 'alpine-explorer',
      title: 'Alpine Explorer',
      category: 'nature',
      categoryLabel: 'Nature & Wildlife',
      icon: 'forest',
      description: 'Paint the Alpine Woodland & Deer canvas using sage and ochre pigments.',
      detailDescription: 'Painted the Alpine Woodland & Deer canvas using sage and warm ochre pigments.',
      unlocked: natureStats.isComplete,
      progress: natureStats.painted,
      total: natureStats.total,
      pct: natureStats.pct,
      earnedDate: natureStats.isComplete ? 'Dec 22' : undefined,
      targetView: 'studio',
      targetSceneId: 'nature',
      ctaLabel: natureStats.isComplete ? 'Repaint in Studio' : 'Paint Scene',
    },
    {
      id: 'lantern-keeper',
      title: 'Lantern Keeper',
      category: 'festives',
      categoryLabel: 'Festives',
      icon: 'celebration',
      description: 'Light every courtyard diya and sky lantern in the Festive Night scene.',
      detailDescription: 'Lit every courtyard diya and sky lantern in the Festive Night scene.',
      unlocked: festivesStats.isComplete,
      progress: festivesStats.painted,
      total: festivesStats.total,
      pct: festivesStats.pct,
      earnedDate: festivesStats.isComplete ? 'Dec 23' : undefined,
      targetView: 'studio',
      targetSceneId: 'festives',
      ctaLabel: festivesStats.isComplete ? 'Repaint in Studio' : 'Finish Lanterns',
    },
    {
      id: 'reef-guardian',
      title: 'Reef Guardian',
      category: 'nature',
      categoryLabel: 'Nature & Wildlife',
      icon: 'waves',
      description: 'Complete the Coral Reef Sea Turtle study with clean number transitions.',
      detailDescription: 'Completed the Coral Reef Sea Turtle study with clean number transitions.',
      unlocked: animalsStats.isComplete,
      progress: animalsStats.painted,
      total: animalsStats.total,
      pct: animalsStats.pct,
      earnedDate: animalsStats.isComplete ? 'Dec 24' : undefined,
      targetView: 'studio',
      targetSceneId: 'animals',
      ctaLabel: animalsStats.isComplete ? 'Repaint in Studio' : 'Finish Turtle',
    },
    {
      id: 'alphabet-master',
      title: 'Numbers 1–13 Explorer',
      category: 'alphabets',
      categoryLabel: 'Number Mastery',
      icon: 'spellcheck',
      description: 'Use every pigment number from 1 through 13 across studio scenes.',
      detailDescription: 'Mastered pigment numbers 1 through 13 across your ColorQuest Atlas scenes.',
      unlocked: aToMCount >= 13,
      progress: aToMCount,
      total: 13,
      pct: Math.round((aToMCount / 13) * 100),
      earnedDate: aToMCount >= 13 ? 'Today' : undefined,
      targetView: 'gallery',
      ctaLabel: 'Browse Packs',
    },
    {
      id: 'savanna-sunset',
      title: 'Savanna Sunset',
      category: 'nature',
      categoryLabel: 'Nature & Wildlife',
      icon: 'paw',
      description: 'Finish the Savanna Elephant & Acacia horizon using warm sunset tones.',
      detailDescription: 'Finish the Savanna Elephant & Acacia horizon using warm terracotta and golden ochre tones.',
      unlocked: elephantStats.isComplete,
      progress: elephantStats.painted,
      total: elephantStats.total,
      pct: elephantStats.pct,
      earnedDate: elephantStats.isComplete ? 'Today' : undefined,
      targetView: 'studio',
      targetSceneId: 'elephant',
      ctaLabel: elephantStats.isComplete ? 'Repaint in Studio' : 'Open Pack',
    },
    {
      id: 'full-aj-collector',
      title: 'Full 1–26 Master',
      category: 'alphabets',
      categoryLabel: 'Number Mastery',
      icon: 'award',
      description: 'Use all 26 pigment numbers from 1 through 26 across any scenes.',
      detailDescription: 'Used all 26 pigment numbers from 1 through 26 across your studio collection.',
      unlocked: fullAZCount >= 26,
      progress: fullAZCount,
      total: 26,
      pct: Math.round((fullAZCount / 26) * 100),
      earnedDate: fullAZCount >= 26 ? 'Today' : undefined,
      targetView: 'challenge',
      ctaLabel: fullAZCount >= 26 ? 'View Mastery' : 'Explore 1–26',
    },
    {
      id: 'full-60-collector',
      title: 'Full 1–60 Virtuoso',
      category: 'alphabets',
      categoryLabel: 'Number Mastery',
      icon: 'award',
      description: `Use all ${MAX_PALETTE_COLORS} extended pigment numbers from 1 through ${MAX_PALETTE_COLORS} across your scenes.`,
      detailDescription: `Used all ${MAX_PALETTE_COLORS} artist shades across the expanded 1–${MAX_PALETTE_COLORS} studio spectrum.`,
      unlocked: full60Count >= MAX_PALETTE_COLORS,
      progress: full60Count,
      total: MAX_PALETTE_COLORS,
      pct: Math.round((full60Count / MAX_PALETTE_COLORS) * 100),
      earnedDate: full60Count >= MAX_PALETTE_COLORS ? 'Today' : undefined,
      targetView: 'challenge',
      ctaLabel: full60Count >= MAX_PALETTE_COLORS ? 'View Mastery' : `Explore 1–${MAX_PALETTE_COLORS}`,
    },
  ];
}

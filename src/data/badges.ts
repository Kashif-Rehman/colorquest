import { BadgeStatus, LetterCode, PaletteId, PersistedStudioState } from '../types';
import {
  ALL_LETTERS,
  MAX_PALETTE_COLORS,
  PALETTES,
  getPaletteById,
  letterToIndex,
} from './palettes';
import { getAllPlayableScenes, getResolvedSceneStats, getSceneById } from './scenes';

export function getSceneNumberRange(letterRange: string): { start: number; end: number } {
  const numMatch = letterRange.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (numMatch) {
    const start = Math.max(1, parseInt(numMatch[1], 10));
    const end = Math.min(MAX_PALETTE_COLORS, Math.max(start, parseInt(numMatch[2], 10)));
    return { start, end };
  }
  const match = letterRange.toUpperCase().match(/([A-Z])\s*[–-]\s*([A-Z])/);
  if (!match) return { start: 1, end: MAX_PALETTE_COLORS };
  const start = Math.max(1, match[1].charCodeAt(0) - 64);
  const rawEnd = match[2].charCodeAt(0) - 64;
  const end = Math.min(MAX_PALETTE_COLORS, rawEnd >= 26 ? MAX_PALETTE_COLORS : Math.max(start, rawEnd));
  return { start, end };
}

export function sceneIncludesLetter(letterRange: string, letter: LetterCode): boolean {
  const num = letterToIndex(letter);
  const { start, end } = getSceneNumberRange(letterRange);
  return num >= start && num <= end;
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return null;
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return null;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function createNearestLetterFinder(paletteId?: PaletteId) {
  const pal = getPaletteById(paletteId ?? 'terracotta-teal');
  const entries = pal.swatches
    .map((sw) => ({ letter: sw.letter, rgb: parseHexRgb(sw.hex) }))
    .filter((e): e is { letter: LetterCode; rgb: [number, number, number] } => e.rgb !== null);

  return (hex: string, maxIdx: number): LetterCode | null => {
    const rgb = parseHexRgb(hex);
    if (!rgb) return null;
    let bestLetter: LetterCode | null = null;
    let bestDist = Infinity;
    for (const entry of entries) {
      if (letterToIndex(entry.letter) > maxIdx) continue;
      const dr = rgb[0] - entry.rgb[0];
      const dg = rgb[1] - entry.rgb[1];
      const db = rgb[2] - entry.rgb[2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestDist) {
        bestDist = d;
        bestLetter = entry.letter;
      }
    }
    return bestLetter;
  };
}

export function computeLetterMastery(state: PersistedStudioState) {
  const map: Record<LetterCode, { total: number; painted: number; left: number; done: boolean }> = {} as Record<
    LetterCode,
    { total: number; painted: number; left: number; done: boolean }
  >;

  // Recognize exact pigments from ALL 7 palettes first
  const hexToLetter = new Map<string, LetterCode>();
  PALETTES.forEach((p) => {
    p.swatches.forEach((sw) => {
      hexToLetter.set(sw.hex.trim().toUpperCase(), sw.letter);
    });
  });

  const allScenes = getAllPlayableScenes();
  const finders = new Map<string, (hex: string, maxIdx: number) => LetterCode | null>();
  const getFinder = (paletteId?: PaletteId) => {
    const key = paletteId ?? 'terracotta-teal';
    let fn = finders.get(key);
    if (!fn) {
      fn = createNearestLetterFinder(paletteId);
      finders.set(key, fn);
    }
    return fn;
  };

  ALL_LETTERS.forEach((letter) => {
    map[letter] = { total: 0, painted: 0, left: 0, done: false };
  });

  const completedCounts = new Map<LetterCode, number>();
  ALL_LETTERS.forEach((letter) => completedCounts.set(letter, 0));

  for (const scene of allScenes) {
    const { start, end } = getSceneNumberRange(scene.letterRange);
    const saved = state.scenes[scene.id];
    const stats = getResolvedSceneStats(scene, saved);

    const includedLetters = new Set<LetterCode>();
    for (const letter of ALL_LETTERS) {
      const idx = letterToIndex(letter);
      if (idx >= start && idx <= end) {
        includedLetters.add(letter);
      }
    }
    for (const r of scene.regions) {
      if (map[r.letter]) includedLetters.add(r.letter);
    }

    for (const letter of includedLetters) {
      map[letter].total += 1;
      if (stats.isComplete) {
        completedCounts.set(letter, (completedCounts.get(letter) ?? 0) + 1);
      }
    }

    const fills = saved?.fills ?? {};
    const fillValues = Object.values(fills);
    const sceneMatched = new Set<LetterCode>();

    if (fillValues.length > 0) {
      const finder = getFinder(scene.preferredPalette ?? state.activePaletteId);
      for (const rawHex of fillValues) {
        const hex = rawHex?.trim().toUpperCase();
        if (!hex || hex === '#FAF6EE') continue;
        const exact = hexToLetter.get(hex);
        const target = exact && includedLetters.has(exact) ? exact : finder(hex, end);
        if (target && map[target]) {
          map[target].painted += 1;
          sceneMatched.add(target);
        }
      }
    }

    // Completed scenes always credit every pigment number in their range even if saved as sampleFilled
    if (stats.isComplete) {
      for (const letter of includedLetters) {
        if (!sceneMatched.has(letter)) {
          map[letter].painted += 1;
        }
      }
    }
  }

  ALL_LETTERS.forEach((letter) => {
    const entry = map[letter];
    const doneScenes = completedCounts.get(letter) ?? 0;
    entry.left = Math.max(0, entry.total - doneScenes);
    entry.done = entry.total > 0 && entry.left === 0;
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

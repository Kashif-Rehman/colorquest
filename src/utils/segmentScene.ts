import { LetterCode, PaletteDef, SceneDef, SwatchDef } from '../types';
import { ALL_LETTERS, indexToLetter } from '../data/palettes';

export const SEG_W = 1376;
export const SEG_H = 768;
export const INK_W = 3840;
export const INK_H = 2160;
export const EXPORT_8K_W = 7680;
export const EXPORT_8K_H = 4320;

export interface DiscoveredRegion {
  id: number;
  letter: LetterCode;
  area: number;
  /** Best interior label coordinates in canvas pixels (0..SEG_W, 0..SEG_H) */
  labelX: number;
  labelY: number;
  /** Approximate largest inner radius at label point (for sizing text cleanly) */
  innerRadius: number;
  /** Bounding box in canvas pixels for fast partial repaint */
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** Pixel indices inside this region (stored flat for instant O(area) fill!) */
  pixels: Int32Array;
  /** True when this region belongs to the second color of a built-in Duo swatch */
  isDuoSecondary?: boolean;
  /** Exact sampled 24-bit photo hex color for infinite-resolution Ultra-HD vector fills */
  trueHex?: string;
}

export interface SegmentedScene {
  width: number;
  height: number;
  /** Ink barrier mask (1 = ink line, 0 = fillable region pixel) */
  wallMap: Uint8Array;
  /** Pixel -> DiscoveredRegion.id for playable areas and absorbed slivers */
  regionIdMap: Int32Array;
  /** Pixel -> nearest DiscoveredRegion.id across ALL 100% of pixels (guarantees zero empty holes on completion) */
  fullOwnerMap: Int32Array;
  /** Crisp transparent-background ink line-art overlay ready to composite on top & export at 4K/8K */
  inkImageData: ImageData;
  /** Infinite-resolution smoothed vector SVG path for region borders (stays razor-sharp at 2000%+ zoom) */
  contourPathD: string | null;
  /** Infinite-resolution fine internal detail SVG path (eyes, window panes, petals, ripples, B&W maps) shown before & after painting */
  detailPathD: string | null;
  /** Exact closed SVG boundary path per region (evenodd) matching contourPathD to 0.00px */
  regionPathDs: string[];
  /** All playable enclosed regions */
  regions: DiscoveredRegion[];
  /** True-to-photo palette extracted directly from preview artwork (or the selected preset palette) */
  effectivePalette: PaletteDef;
  /** Exact packed ABGR pixels straight from the original photo (0-bit error painting!) */
  photoPixels: Uint32Array | null;
}

interface StageConfig {
  minArea: number;
  maxRegions: number;
  minInnerRadius: number;
  allowedLetters: LetterCode[];
  inkThreshold: number;
}

const FULL_SET: LetterCode[] = ALL_LETTERS;

function getStageConfig(scene: SceneDef): StageConfig {
  if (scene.id.includes('-easy-')) {
    const tier = scene.stage ?? 1;
    if (tier <= 1) {
      return {
        minArea: 140,
        maxRegions: 150,
        minInnerRadius: 3.1,
        allowedLetters: FULL_SET.slice(0, 22),
        inkThreshold: 204,
      };
    }
    if (tier === 2) {
      return {
        minArea: 115,
        maxRegions: 185,
        minInnerRadius: 2.8,
        allowedLetters: FULL_SET.slice(0, 26),
        inkThreshold: 204,
      };
    }
    return {
      minArea: 95,
      maxRegions: 220,
      minInnerRadius: 2.5,
      allowedLetters: FULL_SET.slice(0, 30),
      inkThreshold: 204,
    };
  }
  switch (scene.id) {
    case 'worldmap':
      return {
        minArea: 56,
        maxRegions: 220,
        minInnerRadius: 2.2,
        allowedLetters: FULL_SET.slice(0, 28),
        inkThreshold: 204,
      };
    case 'coastal':
      return {
        minArea: 48,
        maxRegions: 320,
        minInnerRadius: 2.0,
        allowedLetters: FULL_SET.slice(0, 34),
        inkThreshold: 204,
      };
    case 'archipelago':
      return {
        minArea: 42,
        maxRegions: 400,
        minInnerRadius: 1.9,
        allowedLetters: FULL_SET.slice(0, 40),
        inkThreshold: 205,
      };
    case 'europe':
      return {
        minArea: 38,
        maxRegions: 480,
        minInnerRadius: 1.8,
        allowedLetters: FULL_SET.slice(0, 48),
        inkThreshold: 206,
      };
    case 'grandatlas':
      return {
        minArea: 32,
        maxRegions: 600,
        minInnerRadius: 1.7,
        allowedLetters: FULL_SET,
        inkThreshold: 206,
      };
    case 'elephant':
      return {
        minArea: 48,
        maxRegions: 280,
        minInnerRadius: 2.0,
        allowedLetters: FULL_SET,
        inkThreshold: 204,
      };
    case 'nature':
      return {
        minArea: 42,
        maxRegions: 360,
        minInnerRadius: 1.9,
        allowedLetters: FULL_SET,
        inkThreshold: 204,
      };
    case 'festives':
      return {
        minArea: 38,
        maxRegions: 420,
        minInnerRadius: 1.8,
        allowedLetters: FULL_SET,
        inkThreshold: 206,
      };
    case 'animals':
      return {
        minArea: 40,
        maxRegions: 380,
        minInnerRadius: 1.9,
        allowedLetters: FULL_SET,
        inkThreshold: 204,
      };
    case 'nature-sakura':
    case 'nature-waterfall':
    case 'nature-autumn':
      return {
        minArea: 38,
        maxRegions: scene.id === 'nature-waterfall' ? 440 : 420,
        minInnerRadius: 1.8,
        allowedLetters: FULL_SET,
        inkThreshold: 205,
      };
    case 'food-ramen':
    case 'food-patisserie':
    case 'food-mezze':
      return {
        minArea: 36,
        maxRegions: scene.id === 'food-patisserie' ? 460 : 440,
        minInnerRadius: 1.8,
        allowedLetters: FULL_SET,
        inkThreshold: 206,
      };
    case 'interior-nook':
    case 'interior-studio':
      return {
        minArea: 36,
        maxRegions: scene.id === 'interior-studio' ? 460 : 440,
        minInnerRadius: 1.8,
        allowedLetters: FULL_SET,
        inkThreshold: 206,
      };
    case 'interior-conservatory':
    case 'culture-morocco':
    case 'animals-peacock':
    case 'festives-winter':
    case 'nature-coralreef':
    case 'interior-aquarium':
    case 'culture-bluealley':
    case 'animals-butterfly':
    case 'festives-carousel':
    case 'space-observatory':
    case 'space-greenhouse':
    case 'fantasy-skycastle':
    case 'fantasy-treehouse':
    case 'fantasy-mermaid':
    case 'travel-train':
    case 'travel-balloons':
    case 'travel-fjordtram':
    case 'botanical-terrarium':
      return {
        minArea: 34,
        maxRegions:
          scene.id === 'fantasy-treehouse' || scene.id === 'culture-morocco'
            ? 580
            : scene.id === 'nature-coralreef' ||
                scene.id === 'interior-aquarium' ||
                scene.id === 'animals-butterfly' ||
                scene.id === 'space-greenhouse' ||
                scene.id === 'fantasy-mermaid' ||
                scene.id === 'travel-train' ||
                scene.id === 'travel-balloons' ||
                scene.id === 'travel-fjordtram'
              ? 540
              : 500,
        minInnerRadius: 1.7,
        allowedLetters: FULL_SET,
        inkThreshold: 207,
      };
    case 'botanical-stainedglass':
    case 'botanical-mosaic':
    case 'ocean-jellyreef':
    case 'neon-diner':
    case 'arch-crystal':
    case 'arch-rotunda':
      return {
        minArea: 30,
        maxRegions: 620,
        minInnerRadius: 1.6,
        allowedLetters: FULL_SET,
        inkThreshold: 208,
      };
    default:
      return {
        minArea: 36,
        maxRegions: 460,
        minInnerRadius: 1.8,
        allowedLetters: FULL_SET,
        inkThreshold: 206,
      };
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [161, 53, 22];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

interface PaletteRgbEntry {
  letter: LetterCode;
  r: number;
  g: number;
  b: number;
}

function buildPaletteRgbEntries(palette: PaletteDef, allowed: LetterCode[]): PaletteRgbEntry[] {
  const byCode = new Map(palette.swatches.map((s) => [s.letter, s]));
  const entries: PaletteRgbEntry[] = [];
  for (const letter of allowed) {
    const sw = byCode.get(letter);
    if (!sw) continue;
    const [r, g, b] = hexToRgb(sw.hex);
    entries.push({ letter, r, g, b });
  }
  return entries;
}

/** Perceptual weighted squared RGB distance (ITU-R BT.601 weights). */
function perceptualDistSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
}

function nearestPaletteLetter(
  r: number,
  g: number,
  b: number,
  entries: PaletteRgbEntry[]
): LetterCode {
  let bestLetter = entries[0]?.letter ?? 'A';
  let bestDist = Infinity;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const dist = perceptualDistSq(r, g, b, e.r, e.g, e.b);
    if (dist < bestDist) {
      bestDist = dist;
      bestLetter = e.letter;
    }
  }
  return bestLetter;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    clamp(r).toString(16).padStart(2, '0') +
    clamp(g).toString(16).padStart(2, '0') +
    clamp(b).toString(16).padStart(2, '0')
  ).toUpperCase();
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function describePhotoColor(r: number, g: number, b: number): string {
  const [h, s, l] = rgbToHsl(r, g, b);
  if (l > 0.9) return 'Pure White';
  if (l < 0.14) return 'Deep Ink';
  if (s < 0.12) {
    if (l > 0.72) return 'Soft Mist';
    if (l > 0.45) return 'Stone Gray';
    return 'Slate Shadow';
  }
  const prefix = l > 0.74 ? 'Light ' : l < 0.32 ? 'Deep ' : '';
  if (h < 18 || h >= 342) return `${prefix}Red`;
  if (h < 42) return `${prefix}Orange`;
  if (h < 68) return `${prefix}Yellow`;
  if (h < 96) return `${prefix}Lime`;
  if (h < 156) return `${prefix}Green`;
  if (h < 192) return `${prefix}Teal`;
  if (h < 228) return `${prefix}Sky Blue`;
  if (h < 262) return `${prefix}Blue`;
  if (h < 296) return `${prefix}Violet`;
  return `${prefix}Pink`;
}

/**
 * Sample the true interior RGB color of a region directly from the photo,
 * skipping pixels adjacent to dark ink walls so outlines never muddy the shade.
 */
function sampleRegionTrueRgb(
  pixels: Int32Array,
  prevData: Uint8ClampedArray,
  wallMap: Uint8Array
): [number, number, number] {
  const step = Math.max(1, Math.floor(pixels.length / 120));
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let count = 0;

  // First pass: pure interior pixels away from dark ink borders
  for (let k = 0; k < pixels.length; k += step) {
    const idx = pixels[k];
    const y = (idx / SEG_W) | 0;
    const x = idx - y * SEG_W;
    if (
      x > 0 &&
      x < SEG_W - 1 &&
      y > 0 &&
      y < SEG_H - 1 &&
      (wallMap[idx - 1] === 1 ||
        wallMap[idx + 1] === 1 ||
        wallMap[idx - SEG_W] === 1 ||
        wallMap[idx + SEG_W] === 1)
    ) {
      continue;
    }
    const p = idx * 4;
    sr += prevData[p];
    sg += prevData[p + 1];
    sb += prevData[p + 2];
    count++;
  }

  // Fallback for very narrow slivers where every pixel touches a wall
  if (count === 0) {
    for (let k = 0; k < pixels.length; k += step) {
      const p = pixels[k] * 4;
      sr += prevData[p];
      sg += prevData[p + 1];
      sb += prevData[p + 2];
      count++;
    }
  }

  if (count === 0) return [180, 175, 165];
  return [sr / count, sg / count, sb / count];
}

/**
 * Extract true-to-photo shades with NO color count limit, tightly merging only
 * imperceptible JPEG compression noise (perceptual distance <= 7.5) so every visibly
 * distinct hue/tint gets its own accurate swatch without hundreds of duplicate buttons.
 */
function buildAdaptivePhotoPalette(
  scene: SceneDef,
  regionRgbs: Array<[number, number, number]>,
  regionAreas: number[]
): { palette: PaletteDef; regionLetters: LetterCode[]; regionIsSecondary: boolean[] } {
  interface Cluster {
    sumR: number;
    sumG: number;
    sumB: number;
    r: number;
    g: number;
    b: number;
    weight: number;
    members: number[];
  }

  // Anchor cluster centers on the largest, purest regions first so dominant hues stay exact
  const order = Array.from({ length: regionRgbs.length }, (_, i) => i).sort(
    (a, b) => regionAreas[b] - regionAreas[a]
  );

  const clusters: Cluster[] = [];
  const MERGE_TOL_SQ = 7.5 * 7.5;

  for (let k = 0; k < order.length; k++) {
    const i = order[k];
    const [r, g, b] = regionRgbs[i];
    const w = Math.max(1, regionAreas[i]);

    let bestCluster: Cluster | null = null;
    let bestDist = MERGE_TOL_SQ;

    for (let cIdx = 0; cIdx < clusters.length; cIdx++) {
      const c = clusters[cIdx];
      const d = perceptualDistSq(r, g, b, c.r, c.g, c.b);
      if (d <= bestDist) {
        bestDist = d;
        bestCluster = c;
      }
    }

    if (bestCluster) {
      bestCluster.sumR += r * w;
      bestCluster.sumG += g * w;
      bestCluster.sumB += b * w;
      bestCluster.weight += w;
      bestCluster.r = bestCluster.sumR / bestCluster.weight;
      bestCluster.g = bestCluster.sumG / bestCluster.weight;
      bestCluster.b = bestCluster.sumB / bestCluster.weight;
      bestCluster.members.push(i);
    } else {
      clusters.push({
        sumR: r * w,
        sumG: g * w,
        sumB: b * w,
        r,
        g,
        b,
        weight: w,
        members: [i],
      });
    }
  }

  // Sort extracted swatches smoothly by hue family (warm-to-cool flow, neutrals at the end)
  clusters.sort((ca, cb) => {
    const [ha, sa, la] = rgbToHsl(ca.r, ca.g, ca.b);
    const [hb, sb, lb] = rgbToHsl(cb.r, cb.g, cb.b);
    const neutralA = sa < 0.14 ? 0 : 1;
    const neutralB = sb < 0.14 ? 0 : 1;
    if (neutralA !== neutralB) return neutralB - neutralA;
    if (neutralA === 0) return lb - la;
    if (Math.abs(ha - hb) > 16) return ha - hb;
    return lb - la;
  });

  // On difficult / high-path maps, automatically combine pairs of closely related
  // neighboring shades into built-in split 2-color Duo swatches (e.g., #50 shows 2 colors at once!)
  const enableAutoDuo =
    clusters.length >= 16 &&
    (regionRgbs.length >= 480 || scene.difficulty === 'Hard' || scene.difficulty === 'Master');

  interface SwatchGroup {
    primary: Cluster;
    secondary: Cluster | null;
  }

  const groups: SwatchGroup[] = [];
  if (enableAutoDuo) {
    const MAX_DUO_DIST_SQ = 38 * 38;
    const targetPairs = Math.max(2, Math.floor(clusters.length * 0.24));

    interface PairCand {
      i: number;
      j: number;
      score: number;
    }
    const candidates: PairCand[] = [];
    for (let i = 0; i < clusters.length - 1; i++) {
      const a = clusters[i];
      const b = clusters[i + 1];
      const distSq = perceptualDistSq(a.r, a.g, a.b, b.r, b.g, b.b);
      if (distSq > MAX_DUO_DIST_SQ) continue;
      // Favor pairing close harmonious shades and smaller cluster counts so difficult maps feel cleaner
      const sizePenalty = (a.members.length + b.members.length) * 60;
      candidates.push({ i, j: i + 1, score: distSq + sizePenalty });
    }
    candidates.sort((x, y) => x.score - y.score);

    const pairedIndices = new Map<number, number>();
    const consumed = new Set<number>();
    let created = 0;
    for (const c of candidates) {
      if (created >= targetPairs) break;
      if (consumed.has(c.i) || consumed.has(c.j)) continue;
      pairedIndices.set(c.i, c.j);
      consumed.add(c.i);
      consumed.add(c.j);
      created++;
    }

    for (let i = 0; i < clusters.length; i++) {
      if (pairedIndices.has(i)) {
        const j = pairedIndices.get(i)!;
        const a = clusters[i];
        const b = clusters[j];
        // Dominant shade becomes primary hex, companion shade becomes secondaryHex
        if (b.weight > a.weight) {
          groups.push({ primary: b, secondary: a });
        } else {
          groups.push({ primary: a, secondary: b });
        }
      } else if (!consumed.has(i)) {
        groups.push({ primary: clusters[i], secondary: null });
      }
    }
  } else {
    for (const c of clusters) {
      groups.push({ primary: c, secondary: null });
    }
  }

  let duoCount = 0;
  const swatches: SwatchDef[] = groups.map((g, idx) => {
    const p = g.primary;
    const hex = rgbToHex(p.r, p.g, p.b);
    const nameA = describePhotoColor(p.r, p.g, p.b);
    const lum = 0.299 * p.r + 0.587 * p.g + 0.114 * p.b;

    if (g.secondary) {
      duoCount++;
      const s = g.secondary;
      const secondaryHex = rgbToHex(s.r, s.g, s.b);
      const nameB = describePhotoColor(s.r, s.g, s.b);
      return {
        letter: indexToLetter(idx + 1),
        name: nameA === nameB ? `${nameA} Duo` : `${nameA} + ${nameB}`,
        hex,
        secondaryHex,
        darkText: lum > 152,
      };
    }

    return {
      letter: indexToLetter(idx + 1),
      name: nameA,
      hex,
      darkText: lum > 152,
    };
  });

  const regionLetters: LetterCode[] = new Array(regionRgbs.length).fill(indexToLetter(1));
  const regionIsSecondary: boolean[] = new Array(regionRgbs.length).fill(false);
  groups.forEach((g, idx) => {
    const letter = indexToLetter(idx + 1);
    for (const mIdx of g.primary.members) {
      regionLetters[mIdx] = letter;
      regionIsSecondary[mIdx] = false;
    }
    if (g.secondary) {
      for (const mIdx of g.secondary.members) {
        regionLetters[mIdx] = letter;
        regionIsSecondary[mIdx] = true;
      }
    }
  });

  // Pick 4 balanced representative hexes for the palette button preview
  const previewHexes: string[] = [];
  if (swatches.length > 0) {
    const picks = [0, 0.33, 0.66, 0.99];
    for (const frac of picks) {
      const idx = Math.min(swatches.length - 1, Math.floor(frac * (swatches.length - 1)));
      if (!previewHexes.includes(swatches[idx].hex)) previewHexes.push(swatches[idx].hex);
    }
  }

  return {
    palette: {
      id: scene.preferredPalette ?? 'terracotta-teal',
      name: 'Original Photo Colors',
      subtitle:
        duoCount > 0
          ? `${swatches.length} swatches (${duoCount} duo) matched from the photo`
          : `${swatches.length} true shades matched directly from the photo`,
      previewHexes: previewHexes.length > 0 ? previewHexes : ['#C24D2C', '#2A7F62', '#3B82B6', '#F4B942'],
      swatches,
    },
    regionLetters,
    regionIsSecondary,
  };
}

/**
 * Compute approximate distance from (x, y) to the nearest ink wall in 8 directions.
 */
function measureClearance(wall: Uint8Array, x: number, y: number, maxDist = 42): number {
  const dirs: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  let minDist = maxDist;
  for (const [dx, dy] of dirs) {
    let step = 1;
    while (step < minDist) {
      const nx = x + dx * step;
      const ny = y + dy * step;
      if (nx < 0 || nx >= SEG_W || ny < 0 || ny >= SEG_H) break;
      if (wall[ny * SEG_W + nx] === 1) break;
      step++;
    }
    const trueDist = dx !== 0 && dy !== 0 ? step * 1.414 : step;
    if (trueDist < minDist) minDist = trueDist;
  }
  return minDist;
}

function deterministicHash(seed: number): number {
  let x = (seed ^ 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

interface SeamChain {
  startV: number;
  endV: number;
  closed: boolean;
  oL: number;
  oR: number;
  xs: number[];
  ys: number[];
}

/**
 * Extract smooth, infinite-resolution vector SVG contour paths AND exact per-region
 * closed boundary paths (evenodd) from the region owner map. Because every region
 * shares the exact same smoothed seam chains with `contourPathD`, painted fills,
 * swatch highlights, and ink outlines align to 0.00px at any zoom (up to 1200%+).
 */
function buildVectorContours(
  fullOwnerMap: Int32Array,
  regionCount: number,
  includeInteriorContours: boolean
): { contourPathD: string | null; regionPathDs: string[] } {
  const VW = SEG_W + 1;
  const VH = SEG_H + 1;
  const vCount = VW * VH;

  // Store undirected edges with exact left/right owners relative to va -> vb
  const edgesA: number[] = [];
  const edgesB: number[] = [];
  const edgeOL: number[] = [];
  const edgeOR: number[] = [];
  const deg = new Uint8Array(vCount);

  const pushEdge = (va: number, vb: number, oL: number, oR: number) => {
    edgesA.push(va);
    edgesB.push(vb);
    edgeOL.push(oL);
    edgeOR.push(oR);
    deg[va]++;
    deg[vb]++;
  };

  // Horizontal edges (va -> vb goes RIGHT (+1,0): top is LEFT, bottom is RIGHT)
  for (let y = 0; y <= SEG_H; y++) {
    const vRow = y * VW;
    const topRow = (y - 1) * SEG_W;
    const botRow = y * SEG_W;
    for (let x = 0; x < SEG_W; x++) {
      const topO = y > 0 ? fullOwnerMap[topRow + x] : -1;
      const botO = y < SEG_H ? fullOwnerMap[botRow + x] : -1;
      if (topO !== botO) {
        pushEdge(vRow + x, vRow + x + 1, topO, botO);
      }
    }
  }

  // Vertical edges (va -> vb goes DOWN (0,+1): rightPix is LEFT, leftPix is RIGHT)
  for (let y = 0; y < SEG_H; y++) {
    const row = y * SEG_W;
    const vRow = y * VW;
    for (let x = 0; x <= SEG_W; x++) {
      const leftPixO = x > 0 ? fullOwnerMap[row + x - 1] : -1;
      const rightPixO = x < SEG_W ? fullOwnerMap[row + x] : -1;
      if (leftPixO !== rightPixO) {
        pushEdge(vRow + x, vRow + VW + x, rightPixO, leftPixO);
      }
    }
  }

  const eCount = edgesA.length;
  if (eCount === 0) {
    return {
      contourPathD: includeInteriorContours ? '' : null,
      regionPathDs: new Array<string>(regionCount).fill(''),
    };
  }

  // CSR adjacency list: each vertex has at most 4 grid edges
  const head = new Int32Array(vCount);
  let cursor = 0;
  for (let v = 0; v < vCount; v++) {
    head[v] = cursor;
    cursor += deg[v];
  }
  const adjEdge = new Int32Array(cursor);
  const writePtr = new Int32Array(head);
  for (let e = 0; e < eCount; e++) {
    adjEdge[writePtr[edgesA[e]]++] = e;
    adjEdge[writePtr[edgesB[e]]++] = e;
  }

  const visited = new Uint8Array(eCount);
  const chains: SeamChain[] = [];
  const contourParts: string[] = [];

  const fmt = (n: number) => {
    const r = Math.round(n * 100) / 100;
    return Number.isInteger(r) ? `${r}` : r.toFixed(2).replace(/0$/, '');
  };

  // Emit mathematically symmetric quadratic Bézier curves so adjacent region fills
  // (forward vs backward traversal) and ink contours align to 0.0000px at 2000%+ zoom.
  const emitOpenChain = (
    xs: number[],
    ys: number[],
    forward: boolean,
    isStraight: boolean,
    includeMove: boolean
  ): string => {
    const m = xs.length;
    if (m < 2) return '';
    const gx = (k: number) => (forward ? xs[k] : xs[m - 1 - k]);
    const gy = (k: number) => (forward ? ys[k] : ys[m - 1 - k]);
    let d = includeMove ? `M${fmt(gx(0))} ${fmt(gy(0))}` : '';
    if (isStraight || m === 2) {
      for (let k = 1; k < m; k++) {
        d += `L${fmt(gx(k))} ${fmt(gy(k))}`;
      }
      return d;
    }
    if (m === 3) {
      d += `Q${fmt(gx(1))} ${fmt(gy(1))} ${fmt(gx(2))} ${fmt(gy(2))}`;
      return d;
    }
    for (let k = 1; k < m - 2; k++) {
      const cx = gx(k);
      const cy = gy(k);
      const mx = (cx + gx(k + 1)) * 0.5;
      const my = (cy + gy(k + 1)) * 0.5;
      d += `Q${fmt(cx)} ${fmt(cy)} ${fmt(mx)} ${fmt(my)}`;
    }
    d += `Q${fmt(gx(m - 2))} ${fmt(gy(m - 2))} ${fmt(gx(m - 1))} ${fmt(gy(m - 1))}`;
    return d;
  };

  const emitClosedLoop = (xs: number[], ys: number[]): string => {
    const m = xs.length;
    if (m < 3) return '';
    const startX = (xs[m - 1] + xs[0]) * 0.5;
    const startY = (ys[m - 1] + ys[0]) * 0.5;
    let d = `M${fmt(startX)} ${fmt(startY)}`;
    for (let k = 0; k < m; k++) {
      const next = (k + 1) % m;
      const mx = (xs[k] + xs[next]) * 0.5;
      const my = (ys[k] + ys[next]) * 0.5;
      d += `Q${fmt(xs[k])} ${fmt(ys[k])} ${fmt(mx)} ${fmt(my)}`;
    }
    return `${d}Z`;
  };

  const smoothAndStore = (
    startV: number,
    endV: number,
    pts: number[],
    closed: boolean,
    oL: number,
    oR: number
  ) => {
    const len = pts.length / 2;
    if (len < 2) return;

    // Only smooth interior seams; keep frame border edges perfectly flush to canvas corners
    const isFrameEdge = oL < 0 || oR < 0;
    let curr = pts;
    if (!isFrameEdge) {
      // 3-pass endpoint-pinned smoothing eliminates pixel stair-stepping at 2000%+ zoom
      for (let pass = 0; pass < 3; pass++) {
        const next = new Array<number>(curr.length);
        for (let i = 0; i < len; i++) {
          if (!closed && (i === 0 || i === len - 1)) {
            next[i * 2] = curr[i * 2];
            next[i * 2 + 1] = curr[i * 2 + 1];
            continue;
          }
          const prevIdx = (i - 1 + len) % len;
          const nextIdx = (i + 1) % len;
          next[i * 2] = curr[prevIdx * 2] * 0.25 + curr[i * 2] * 0.5 + curr[nextIdx * 2] * 0.25;
          next[i * 2 + 1] =
            curr[prevIdx * 2 + 1] * 0.25 + curr[i * 2 + 1] * 0.5 + curr[nextIdx * 2 + 1] * 0.25;
        }
        curr = next;
      }
    }

    // Light collinear simplification cuts SVG size significantly without losing curves
    const simpX: number[] = [curr[0]];
    const simpY: number[] = [curr[1]];
    for (let i = 1; i < len - 1; i++) {
      const ax = simpX[simpX.length - 1];
      const ay = simpY[simpY.length - 1];
      const bx = curr[i * 2];
      const by = curr[i * 2 + 1];
      const cx = curr[(i + 1) * 2];
      const cy = curr[(i + 1) * 2 + 1];
      const dx = cx - ax;
      const dy = cy - ay;
      const dLen = Math.hypot(dx, dy);
      if (dLen > 0.001) {
        const perp = Math.abs(dx * (ay - by) - (ax - bx) * dy) / dLen;
        if (perp < 0.14 && (isFrameEdge || dLen < 10)) continue;
      }
      simpX.push(bx);
      simpY.push(by);
    }
    simpX.push(curr[(len - 1) * 2]);
    simpY.push(curr[(len - 1) * 2 + 1]);

    chains.push({ startV, endV, closed, oL, oR, xs: simpX, ys: simpY });

    if (includeInteriorContours && !isFrameEdge) {
      const d = closed
        ? emitClosedLoop(simpX, simpY)
        : emitOpenChain(simpX, simpY, true, false, true);
      if (d) contourParts.push(d);
    }
  };

  const traceFrom = (startV: number, startE: number) => {
    const fwd = edgesA[startE] === startV;
    const oL = fwd ? edgeOL[startE] : edgeOR[startE];
    const oR = fwd ? edgeOR[startE] : edgeOL[startE];

    const pts: number[] = [startV % VW, (startV / VW) | 0];
    let curV = startV;
    let curE = startE;
    let closed = false;

    while (true) {
      visited[curE] = 1;
      const nextV = edgesA[curE] === curV ? edgesB[curE] : edgesA[curE];
      if (nextV === startV && pts.length >= 4) {
        closed = true;
        curV = nextV;
        break;
      }
      pts.push(nextV % VW, (nextV / VW) | 0);
      curV = nextV;
      if (deg[curV] !== 2) break;

      const s = head[curV];
      const eEnd = s + deg[curV];
      let found = -1;
      for (let k = s; k < eEnd; k++) {
        const cand = adjEdge[k];
        if (visited[cand] === 0) {
          found = cand;
          break;
        }
      }
      if (found < 0) break;
      curE = found;
    }

    smoothAndStore(startV, curV, pts, closed, oL, oR);
  };

  // Pass 1: trace open chains starting strictly from junction/corner vertices (deg !== 2)
  for (let e = 0; e < eCount; e++) {
    if (visited[e] === 1) continue;
    if (deg[edgesA[e]] !== 2) {
      traceFrom(edgesA[e], e);
    } else if (deg[edgesB[e]] !== 2) {
      traceFrom(edgesB[e], e);
    }
  }

  // Pass 2: remaining unvisited edges form pure closed loops
  for (let e = 0; e < eCount; e++) {
    if (visited[e] === 0) traceFrom(edgesA[e], e);
  }

  // Assemble exact closed region boundary SVG paths (interior kept on RIGHT side -> evenodd)
  interface DirSeg {
    chainIdx: number;
    forward: boolean;
    startV: number;
    endV: number;
    used: boolean;
  }

  const regionParts: string[][] = Array.from({ length: regionCount }, () => []);
  const regionOpenSegs: DirSeg[][] = Array.from({ length: regionCount }, () => []);

  for (let ci = 0; ci < chains.length; ci++) {
    const ch = chains[ci];
    if (ch.closed) {
      const d = emitClosedLoop(ch.xs, ch.ys);
      if (d) {
        if (ch.oR >= 0 && ch.oR < regionCount) regionParts[ch.oR].push(d);
        if (ch.oL >= 0 && ch.oL < regionCount) regionParts[ch.oL].push(d);
      }
    } else {
      if (ch.oR >= 0 && ch.oR < regionCount) {
        regionOpenSegs[ch.oR].push({
          chainIdx: ci,
          forward: true,
          startV: ch.startV,
          endV: ch.endV,
          used: false,
        });
      }
      if (ch.oL >= 0 && ch.oL < regionCount) {
        regionOpenSegs[ch.oL].push({
          chainIdx: ci,
          forward: false,
          startV: ch.endV,
          endV: ch.startV,
          used: false,
        });
      }
    }
  }

  const TWO_PI = Math.PI * 2;
  const pickRightTurn = (inDx: number, inDy: number, cands: DirSeg[]): DirSeg => {
    const aBack = Math.atan2(-inDy, -inDx);
    let best = cands[0];
    let bestScore = Infinity;
    for (let i = 0; i < cands.length; i++) {
      const seg = cands[i];
      const ch = chains[seg.chainIdx];
      const n = ch.xs.length;
      const ox = seg.forward ? ch.xs[1] - ch.xs[0] : ch.xs[n - 2] - ch.xs[n - 1];
      const oy = seg.forward ? ch.ys[1] - ch.ys[0] : ch.ys[n - 2] - ch.ys[n - 1];
      const aOut = Math.atan2(oy, ox);
      const ccwFromBack = (aBack - aOut + TWO_PI) % TWO_PI;
      if (ccwFromBack < bestScore) {
        bestScore = ccwFromBack;
        best = seg;
      }
    }
    return best;
  };

  for (let r = 0; r < regionCount; r++) {
    const segs = regionOpenSegs[r];
    if (segs.length === 0) continue;

    const byStart = new Map<number, DirSeg[]>();
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      let arr = byStart.get(s.startV);
      if (!arr) {
        arr = [];
        byStart.set(s.startV, arr);
      }
      arr.push(s);
    }

    for (let i = 0; i < segs.length; i++) {
      const first = segs[i];
      if (first.used) continue;

      const loopStartV = first.startV;
      let cur = first;
      let loopD = '';
      let firstPt = true;
      let inDx = 1;
      let inDy = 0;

      while (true) {
        cur.used = true;
        const ch = chains[cur.chainIdx];
        const isFrameEdge = ch.oL < 0 || ch.oR < 0;
        const len = ch.xs.length;

        loopD += emitOpenChain(ch.xs, ch.ys, cur.forward, isFrameEdge, firstPt);
        firstPt = false;

        if (cur.forward) {
          inDx = ch.xs[len - 1] - ch.xs[len - 2];
          inDy = ch.ys[len - 1] - ch.ys[len - 2];
        } else {
          inDx = ch.xs[0] - ch.xs[1];
          inDy = ch.ys[0] - ch.ys[1];
        }

        const nextV = cur.endV;
        if (nextV === loopStartV) break;

        const list = byStart.get(nextV);
        if (!list) break;
        const unused: DirSeg[] = [];
        for (let k = 0; k < list.length; k++) {
          if (!list[k].used) unused.push(list[k]);
        }
        if (unused.length === 0) break;
        cur = unused.length === 1 ? unused[0] : pickRightTurn(inDx, inDy, unused);
      }

      if (loopD) {
        regionParts[r].push(`${loopD}Z`);
      }
    }
  }

  return {
    contourPathD: includeInteriorContours ? contourParts.join('') : null,
    regionPathDs: regionParts.map((arr) => arr.join('')),
  };
}

/**
 * Trace any binary ink/detail mask into ultra-HD, silky smooth quadratic Bézier SVG
 * centerlines (Zhang-Suen skeleton thinning + 8-connected chain tracing).
 * Captures every fine internal detail (eyes, pupils, smiles, window panes, petals,
 * ripples, feathers, brick seams, and classic B&W cartography lines) BEFORE painting.
 */
function buildDetailVectorPath(
  rawMask: Uint8Array,
  width: number,
  height: number,
  ownerMapToSkip: Int32Array | null
): string {
  const total = width * height;
  const img = new Uint8Array(rawMask);

  // Light Zhang-Suen thinning (2 passes keeps corners, eyes, curls & filigree intact without over-eroding)
  const toRemove: number[] = [];
  for (let iter = 0; iter < 2; iter++) {
    let changed = false;
    for (let step = 0; step < 2; step++) {
      toRemove.length = 0;
      for (let y = 1; y < height - 1; y++) {
        const row = y * width;
        for (let x = 1; x < width - 1; x++) {
          const i = row + x;
          if (img[i] === 0) continue;
          const p2 = img[i - width];
          const p3 = img[i - width + 1];
          const p4 = img[i + 1];
          const p5 = img[i + width + 1];
          const p6 = img[i + width];
          const p7 = img[i + width - 1];
          const p8 = img[i - 1];
          const p9 = img[i - width - 1];

          const b = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (b < 2 || b > 6) continue;

          let a = 0;
          if (p2 === 0 && p3 === 1) a++;
          if (p3 === 0 && p4 === 1) a++;
          if (p4 === 0 && p5 === 1) a++;
          if (p5 === 0 && p6 === 1) a++;
          if (p6 === 0 && p7 === 1) a++;
          if (p7 === 0 && p8 === 1) a++;
          if (p8 === 0 && p9 === 1) a++;
          if (p9 === 0 && p2 === 1) a++;
          if (a !== 1) continue;

          if (step === 0) {
            if (p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0) toRemove.push(i);
          } else {
            if (p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0) toRemove.push(i);
          }
        }
      }
      if (toRemove.length > 0) {
        changed = true;
        for (let k = 0; k < toRemove.length; k++) {
          img[toRemove[k]] = 0;
        }
      }
    }
    if (!changed) break;
  }

  // Optionally suppress pixels sitting right on a primary region boundary so contourPathD never doubles up
  if (ownerMapToSkip) {
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      for (let x = 1; x < width - 1; x++) {
        const i = row + x;
        if (img[i] === 0) continue;
        const o = ownerMapToSkip[i];
        if (
          o !== ownerMapToSkip[i - 1] ||
          o !== ownerMapToSkip[i + 1] ||
          o !== ownerMapToSkip[i - width] ||
          o !== ownerMapToSkip[i + width]
        ) {
          img[i] = 0;
        }
      }
    }
  }

  // Remove isolated 1px dots left after thinning/boundary removal
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      if (img[i] === 0) continue;
      const n8 =
        img[i - width] +
        img[i + width] +
        img[i - 1] +
        img[i + 1] +
        img[i - width - 1] +
        img[i - width + 1] +
        img[i + width - 1] +
        img[i + width + 1];
      if (n8 === 0) img[i] = 0;
    }
  }

  // Precompute 8-connected degree for each active pixel
  const deg = new Uint8Array(total);
  // 4-connected neighbors first so corners stay crisp and clean
  const nOff = [-width, 1, width, -1, -width + 1, width + 1, width - 1, -width - 1];
  const nDx = [0, 1, 0, -1, 1, 1, -1, -1];
  const nDy = [-1, 0, 1, 0, -1, 1, 1, -1];

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      if (img[i] === 0) continue;
      let d = 0;
      for (let k = 0; k < 8; k++) {
        if (img[i + nOff[k]] === 1) d++;
      }
      deg[i] = d;
    }
  }

  const visited = new Uint8Array(total);
  const parts: string[] = [];
  const fmt = (n: number) => {
    const r = Math.round(n * 10) / 10;
    return Number.isInteger(r) ? `${r}` : r.toFixed(1);
  };

  const emitDetailChain = (ptsX: number[], ptsY: number[], closed: boolean) => {
    const len = ptsX.length;
    // Keep even tiny crisp features (eye catchlights, stars, buttons, distant birds)
    if (len < 3) return;

    let cx = ptsX;
    let cy = ptsY;
    for (let pass = 0; pass < 2; pass++) {
      const nx = new Array<number>(len);
      const ny = new Array<number>(len);
      for (let i = 0; i < len; i++) {
        if (!closed && (i === 0 || i === len - 1)) {
          nx[i] = cx[i];
          ny[i] = cy[i];
          continue;
        }
        const prev = (i - 1 + len) % len;
        const next = (i + 1) % len;
        nx[i] = cx[prev] * 0.25 + cx[i] * 0.5 + cx[next] * 0.25;
        ny[i] = cy[prev] * 0.25 + cy[i] * 0.5 + cy[next] * 0.25;
      }
      cx = nx;
      cy = ny;
    }

    const sx: number[] = [cx[0]];
    const sy: number[] = [cy[0]];
    for (let i = 1; i < len - 1; i++) {
      const ax = sx[sx.length - 1];
      const ay = sy[sy.length - 1];
      const bx = cx[i];
      const by = cy[i];
      const ex = cx[i + 1];
      const ey = cy[i + 1];
      const dx = ex - ax;
      const dy = ey - ay;
      const dLen = Math.hypot(dx, dy);
      if (dLen > 0.001) {
        const perp = Math.abs(dx * (ay - by) - (ax - bx) * dy) / dLen;
        if (perp < 0.18 && dLen < 12) continue;
      }
      sx.push(bx);
      sy.push(by);
    }
    sx.push(cx[len - 1]);
    sy.push(cy[len - 1]);

    const m = sx.length;
    if (m < 2) return;

    if (closed && m >= 3) {
      const stX = (sx[m - 1] + sx[0]) * 0.5;
      const stY = (sy[m - 1] + sy[0]) * 0.5;
      let d = `M${fmt(stX)} ${fmt(stY)}`;
      for (let k = 0; k < m; k++) {
        const nxt = (k + 1) % m;
        d += `Q${fmt(sx[k])} ${fmt(sy[k])} ${fmt((sx[k] + sx[nxt]) * 0.5)} ${fmt((sy[k] + sy[nxt]) * 0.5)}`;
      }
      parts.push(`${d}Z`);
    } else {
      let d = `M${fmt(sx[0])} ${fmt(sy[0])}`;
      if (m === 2) {
        d += `L${fmt(sx[1])} ${fmt(sy[1])}`;
      } else if (m === 3) {
        d += `Q${fmt(sx[1])} ${fmt(sy[1])} ${fmt(sx[2])} ${fmt(sy[2])}`;
      } else {
        for (let k = 1; k < m - 2; k++) {
          d += `Q${fmt(sx[k])} ${fmt(sy[k])} ${fmt((sx[k] + sx[k + 1]) * 0.5)} ${fmt((sy[k] + sy[k + 1]) * 0.5)}`;
        }
        d += `Q${fmt(sx[m - 2])} ${fmt(sy[m - 2])} ${fmt(sx[m - 1])} ${fmt(sy[m - 1])}`;
      }
      parts.push(d);
    }
  };

  const traceFromPixel = (startIdx: number, allowLoop: boolean) => {
    const startY = (startIdx / width) | 0;
    const startX = startIdx - startY * width;
    const ptsX: number[] = [startX + 0.5];
    const ptsY: number[] = [startY + 0.5];
    visited[startIdx] = 1;

    let cur = startIdx;
    let curX = startX;
    let curY = startY;
    let closed = false;

    while (true) {
      let nextIdx = -1;
      let nextX = 0;
      let nextY = 0;
      for (let k = 0; k < 8; k++) {
        const cand = cur + nOff[k];
        if (img[cand] === 0) continue;
        if (visited[cand] === 0) {
          nextIdx = cand;
          nextX = curX + nDx[k];
          nextY = curY + nDy[k];
          break;
        }
      }
      if (nextIdx < 0) {
        if (allowLoop && ptsX.length >= 4) {
          const distToStart = Math.max(
            Math.abs(curX - startX),
            Math.abs(curY - startY)
          );
          if (distToStart <= 1) closed = true;
        }
        break;
      }
      visited[nextIdx] = 1;
      cur = nextIdx;
      curX = nextX;
      curY = nextY;
      ptsX.push(curX + 0.5);
      ptsY.push(curY + 0.5);
      if (deg[cur] !== 2) break;
    }

    emitDetailChain(ptsX, ptsY, closed);
  };

  // Pass 1: trace open chains from endpoints and junctions
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      if (img[i] === 1 && visited[i] === 0 && deg[i] !== 2) {
        traceFromPixel(i, false);
      }
    }
  }

  // Pass 2: trace pure closed loops (eyes, pupils, rings, windows, bubbles)
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const i = row + x;
      if (img[i] === 1 && visited[i] === 0) {
        traceFromPixel(i, true);
      }
    }
  }

  return parts.join('');
}

/**
 * Render both smooth primary vector contours and fine internal detail vector lines
 * into a razor-sharp 4K (3840x2160) raster overlay for crisp PNG snapshots and exports.
 */
function renderContourPath4K(contourPathD: string | null, detailPathD: string | null): ImageData {
  const hiCanvas = document.createElement('canvas');
  hiCanvas.width = INK_W;
  hiCanvas.height = INK_H;
  const hiCtx = hiCanvas.getContext('2d')!;
  if (contourPathD || detailPathD) {
    hiCtx.save();
    hiCtx.scale(INK_W / SEG_W, INK_H / SEG_H);
    hiCtx.lineCap = 'round';
    hiCtx.lineJoin = 'round';
    if (detailPathD) {
      hiCtx.strokeStyle = '#1E1914';
      hiCtx.globalAlpha = 0.86;
      hiCtx.lineWidth = contourPathD ? 0.72 : 1.05;
      hiCtx.stroke(new Path2D(detailPathD));
      hiCtx.globalAlpha = 1;
    }
    if (contourPathD) {
      hiCtx.strokeStyle = '#1A1612';
      hiCtx.lineWidth = 1.1;
      hiCtx.stroke(new Path2D(contourPathD));
    }
    hiCtx.restore();
  }
  return hiCtx.getImageData(0, 0, INK_W, INK_H);
}

/**
 * Build a razor-sharp 3840x2160 transparent-background ink overlay cleanly from
 * either the exact vector paths (preferred for all scenes) or native line art fallback.
 */
function buildHiResInkImageData(
  isColorSource: boolean,
  lineImg: HTMLImageElement,
  contourPathD: string | null,
  detailPathD: string | null
): ImageData {
  if ((isColorSource && contourPathD !== null) || detailPathD) {
    return renderContourPath4K(contourPathD, detailPathD);
  }

  const hiCanvas = document.createElement('canvas');
  hiCanvas.width = INK_W;
  hiCanvas.height = INK_H;
  const hiCtx = hiCanvas.getContext('2d')!;
  hiCtx.imageSmoothingEnabled = true;
  hiCtx.imageSmoothingQuality = 'high';
  hiCtx.fillStyle = '#FAF6EE';
  hiCtx.fillRect(0, 0, INK_W, INK_H);
  hiCtx.drawImage(lineImg, 0, 0, INK_W, INK_H);

  const src = hiCtx.getImageData(0, 0, INK_W, INK_H).data;
  const out = new ImageData(INK_W, INK_H);
  const dst = out.data;
  const total = INK_W * INK_H;
  const mask = new Uint8Array(total);
  const alphaBuf = new Uint8Array(total);

  // Ultra-crisp paper cutoff & steep core ramp keep B&W maps razor sharp even when zoomed in
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const lum = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2];
    if (lum < 190) {
      const t = Math.max(0, Math.min(1, (190 - lum) / (190 - 140)));
      const s = t * t * (3 - 2 * t);
      mask[i] = 1;
      alphaBuf[i] = Math.round(s * 255);
    }
  }

  // Remove isolated dust specks (require at least 2 dark neighbors in 3x3 window)
  for (let y = 1; y < INK_H - 1; y++) {
    const row = y * INK_W;
    for (let x = 1; x < INK_W - 1; x++) {
      const i = row + x;
      if (mask[i] === 0) continue;
      const n =
        mask[i - 1] +
        mask[i + 1] +
        mask[i - INK_W] +
        mask[i + INK_W] +
        mask[i - INK_W - 1] +
        mask[i - INK_W + 1] +
        mask[i + INK_W - 1] +
        mask[i + INK_W + 1];
      if (n >= 2) {
        const p = i * 4;
        dst[p] = 22;
        dst[p + 1] = 19;
        dst[p + 2] = 16;
        dst[p + 3] = alphaBuf[i];
      }
    }
  }
  return out;
}

/**
 * Automatically segments any crisp black-ink line-art image into dozens to hundreds
 * of real enclosed playable coloring regions with well-centered label positions
 * and harmonious letter assignments.
 */
export function segmentLineArtScene(
  scene: SceneDef,
  palette: PaletteDef,
  lineImg: HTMLImageElement,
  previewImg: HTMLImageElement | null,
  usePhotoColors = true
): SegmentedScene {
  const cfg = getStageConfig(scene);

  const off = document.createElement('canvas');
  off.width = SEG_W;
  off.height = SEG_H;
  const offCtx = off.getContext('2d')!;
  offCtx.fillStyle = '#FAF6EE';
  offCtx.fillRect(0, 0, SEG_W, SEG_H);
  offCtx.drawImage(lineImg, 0, 0, SEG_W, SEG_H);
  const srcData = offCtx.getImageData(0, 0, SEG_W, SEG_H).data;

  // Optional full-color reference data for true palette color sampling
  let prevData: Uint8ClampedArray | null = null;
  if (previewImg) {
    const pOff = document.createElement('canvas');
    pOff.width = SEG_W;
    pOff.height = SEG_H;
    const pCtx = pOff.getContext('2d');
    if (pCtx) {
      pCtx.drawImage(previewImg, 0, 0, SEG_W, SEG_H);
      prevData = pCtx.getImageData(0, 0, SEG_W, SEG_H).data;
    }
  }

  const totalPixels = SEG_W * SEG_H;
  const rawWall = new Uint8Array(totalPixels);
  let detailMask: Uint8Array | null = null;
  const inkImageData = new ImageData(SEG_W, SEG_H);
  const id = inkImageData.data;

  // Whenever Original Photo Colors is active with a color photo (or extractInkFromPreview),
  // extract ink outlines and segment DIRECTLY from the color source so outlines sit at 0.0px offset!
  const isColorSource = Boolean(
    scene.extractInkFromPreview || (usePhotoColors && previewImg && lineImg === previewImg)
  );
  const useColorGuided = Boolean(isColorSource && prevData);

  if (isColorSource) {
    // Fast integral-image adaptive darkness + color-edge extractor turns richly inked
    // full-color artwork into crisp transparent black-ink outlines + leak-proof walls
    const stride = SEG_W + 1;
    const lumBuf = new Float32Array(totalPixels);
    const integral = new Float64Array(stride * (SEG_H + 1));

    for (let y = 0; y < SEG_H; y++) {
      let rowSum = 0;
      const rowOffset = y * SEG_W;
      const intRow = (y + 1) * stride;
      const prevIntRow = y * stride;
      for (let x = 0; x < SEG_W; x++) {
        const i = rowOffset + x;
        const p = i * 4;
        const lum = 0.299 * srcData[p] + 0.587 * srcData[p + 1] + 0.114 * srcData[p + 2];
        lumBuf[i] = lum;
        rowSum += lum;
        integral[intRow + x + 1] = integral[prevIntRow + x + 1] + rowSum;
      }
    }

    const r = 5;
    const candidate = new Uint8Array(totalPixels);
    const detailCandidate = new Uint8Array(totalPixels);
    const colorGradMag = new Float32Array(totalPixels);
    const colorGradDx = new Float32Array(totalPixels);
    const colorGradDy = new Float32Array(totalPixels);
    const inkAlpha = new Uint8Array(totalPixels);

    // Precompute 3x3 Sobel RGB gradient magnitude + direction for sharp bright-on-bright edges
    // (catches white clouds on blue sky, red-on-cream stripes, wave foam, sails, stained glass)
    for (let y = 1; y < SEG_H - 1; y++) {
      const row = y * SEG_W;
      for (let x = 1; x < SEG_W - 1; x++) {
        const i = row + x;
        const pTL = (i - SEG_W - 1) * 4;
        const pTC = (i - SEG_W) * 4;
        const pTR = (i - SEG_W + 1) * 4;
        const pML = (i - 1) * 4;
        const pMR = (i + 1) * 4;
        const pBL = (i + SEG_W - 1) * 4;
        const pBC = (i + SEG_W) * 4;
        const pBR = (i + SEG_W + 1) * 4;

        let bestMag = 0;
        let bestGx = 0;
        let bestGy = 0;
        let sumSq = 0;
        for (let c = 0; c < 3; c++) {
          const gx =
            -srcData[pTL + c] + srcData[pTR + c] +
            -2 * srcData[pML + c] + 2 * srcData[pMR + c] +
            -srcData[pBL + c] + srcData[pBR + c];
          const gy =
            -srcData[pTL + c] - 2 * srcData[pTC + c] - srcData[pTR + c] +
            srcData[pBL + c] + 2 * srcData[pBC + c] + srcData[pBR + c];
          const mag = Math.hypot(gx, gy) * 0.25;
          sumSq += mag * mag;
          if (mag > bestMag) {
            bestMag = mag;
            bestGx = gx;
            bestGy = gy;
          }
        }
        const combined = Math.max(bestMag, Math.sqrt(sumSq) * 0.68);
        colorGradMag[i] = combined;
        colorGradDx[i] = bestGx;
        colorGradDy[i] = bestGy;
      }
    }

    for (let y = 1; y < SEG_H - 1; y++) {
      const y0 = Math.max(0, y - r);
      const y1 = Math.min(SEG_H - 1, y + r);
      const rowOffset = y * SEG_W;
      for (let x = 1; x < SEG_W - 1; x++) {
        const x0 = Math.max(0, x - r);
        const x1 = Math.min(SEG_W - 1, x + r);
        const area = (x1 - x0 + 1) * (y1 - y0 + 1);
        const localSum =
          integral[(y1 + 1) * stride + (x1 + 1)] -
          integral[y0 * stride + (x1 + 1)] -
          integral[(y1 + 1) * stride + x0] +
          integral[y0 * stride + x0];
        const localMean = localSum / area;

        const i = rowOffset + x;
        const lum = lumBuf[i];
        const diff = localMean - lum;

        const p = i * 4;
        const maxC = Math.max(srcData[p], srcData[p + 1], srcData[p + 2]);
        const minC = Math.min(srcData[p], srcData[p + 1], srcData[p + 2]);
        const sat = maxC - minC;

        const gMag = colorGradMag[i];
        // Non-maximum suppression along dominant gradient axis keeps color-boundary lines razor-thin 1px
        let isNmsEdge = false;
        if (gMag > 16) {
          const agx = Math.abs(colorGradDx[i]);
          const agy = Math.abs(colorGradDy[i]);
          let g1 = 0;
          let g2 = 0;
          if (agx > agy * 2.414) {
            g1 = colorGradMag[i - 1];
            g2 = colorGradMag[i + 1];
          } else if (agy > agx * 2.414) {
            g1 = colorGradMag[i - SEG_W];
            g2 = colorGradMag[i + SEG_W];
          } else if (colorGradDx[i] * colorGradDy[i] >= 0) {
            g1 = colorGradMag[i - SEG_W - 1];
            g2 = colorGradMag[i + SEG_W + 1];
          } else {
            g1 = colorGradMag[i - SEG_W + 1];
            g2 = colorGradMag[i + SEG_W - 1];
          }
          isNmsEdge = gMag >= g1 && gMag >= g2;
        }

        const isDarkInk = lum < 28 && sat < 48;
        const isLocalStroke = diff > 22 || (diff > 14 && lum < 106);
        const isColorBorder = isNmsEdge && gMag > 26;

        if (isDarkInk || isLocalStroke || isColorBorder) {
          candidate[i] = 1;
          const strength = Math.max(diff * 6.8, isDarkInk ? 250 : 0, isColorBorder ? gMag * 3.8 : 0);
          inkAlpha[i] = Math.max(120, Math.min(255, Math.round(strength)));
        }

        // Exact detail mask catches eyes, pupils, smiles, stars, filigree scrollwork,
        // window mullions, railings, ripples, clouds, and bright-on-bright color borders.
        const isFineDark = lum < 34 && sat < 52;
        const isFineStroke = diff > 16 || (diff > 11 && lum < 112);
        const isFineColorEdge = isNmsEdge && gMag > 19;
        if (isFineDark || isFineStroke || isFineColorEdge) {
          detailCandidate[i] = 1;
        }
      }
    }

    // Despeckle isolated 1px noise dots while preserving all connected contours & fine artwork features
    detailMask = new Uint8Array(totalPixels);
    for (let y = 1; y < SEG_H - 1; y++) {
      const row = y * SEG_W;
      for (let x = 1; x < SEG_W - 1; x++) {
        const i = row + x;
        if (candidate[i] === 1) {
          const neighbors =
            candidate[i - 1] +
            candidate[i + 1] +
            candidate[i - SEG_W] +
            candidate[i + SEG_W] +
            candidate[i - SEG_W - 1] +
            candidate[i - SEG_W + 1] +
            candidate[i + SEG_W - 1] +
            candidate[i + SEG_W + 1];
          if (neighbors >= 2) {
            rawWall[i] = 1;
            const p = i * 4;
            id[p] = 26;
            id[p + 1] = 22;
            id[p + 2] = 18;
            id[p + 3] = inkAlpha[i];
          }
        }
        if (detailCandidate[i] === 1) {
          const dn =
            detailCandidate[i - 1] +
            detailCandidate[i + 1] +
            detailCandidate[i - SEG_W] +
            detailCandidate[i + SEG_W] +
            detailCandidate[i - SEG_W - 1] +
            detailCandidate[i - SEG_W + 1] +
            detailCandidate[i + SEG_W - 1] +
            detailCandidate[i + SEG_W + 1];
          if (dn >= 1) {
            detailMask[i] = 1;
          }
        }
      }
    }
  } else {
    for (let i = 0; i < totalPixels; i++) {
      const p = i * 4;
      const lum = 0.299 * srcData[p] + 0.587 * srcData[p + 1] + 0.114 * srcData[p + 2];
      if (lum < cfg.inkThreshold) {
        rawWall[i] = 1;
      }
      // Crisp transparent ink extraction: keep parchment grain completely transparent
      if (lum < 194) {
        const alpha = Math.max(0, Math.min(255, Math.round(((194 - lum) / 112) * 255)));
        id[p] = 36;
        id[p + 1] = 32;
        id[p + 2] = 28;
        id[p + 3] = alpha;
      }
    }
  }

  // Seal 1-pixel pinholes in hand-drawn lines so flood fill never leaks across faint borders
  const wallMap = new Uint8Array(rawWall);
  for (let y = 1; y < SEG_H - 1; y++) {
    const row = y * SEG_W;
    for (let x = 1; x < SEG_W - 1; x++) {
      const idx = row + x;
      if (rawWall[idx] === 1) continue;
      const lr = rawWall[idx - 1] === 1 && rawWall[idx + 1] === 1;
      const tb = rawWall[idx - SEG_W] === 1 && rawWall[idx + SEG_W] === 1;
      const d1 = rawWall[idx - SEG_W - 1] === 1 && rawWall[idx + SEG_W + 1] === 1;
      const d2 = rawWall[idx - SEG_W + 1] === 1 && rawWall[idx + SEG_W - 1] === 1;
      if (lr || tb || d1 || d2) {
        wallMap[idx] = 1;
      }
    }
  }

  // Full-fidelity segmentation on color-guided scenes (no loss of fine details or shapes!)
  const isEasyPack = scene.id.includes('-easy-');
  const effMinArea = isEasyPack
    ? cfg.minArea
    : useColorGuided
      ? Math.min(cfg.minArea, 28)
      : cfg.minArea;
  const effMinInnerRadius = isEasyPack
    ? cfg.minInnerRadius
    : useColorGuided
      ? Math.min(cfg.minInnerRadius, 1.45)
      : cfg.minInnerRadius;
  const effMaxRegions = isEasyPack
    ? Math.max(cfg.maxRegions, 220)
    : useColorGuided
      ? Math.max(cfg.maxRegions, 1050)
      : cfg.maxRegions;

  // Tighter color tolerances keep bright clouds, stripes, doves, and stained glass cleanly separated
  const STEP_TOL_SQ = isEasyPack ? 14.5 * 14.5 : 9.5 * 9.5;
  const MEAN_TOL_SQ = isEasyPack ? 26.0 * 26.0 : 18.0 * 18.0;
  const SEED_CLEAN_SQ = isEasyPack ? 10.0 * 10.0 : 7.0 * 7.0;

  // Raw connected component scan across the entire illustration
  const visited = new Uint8Array(totalPixels);
  const rawRegions: {
    area: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    pixels: Int32Array;
    labelX: number;
    labelY: number;
    innerRadius: number;
  }[] = [];

  const queueX = new Int16Array(totalPixels);
  const queueY = new Int16Array(totalPixels);
  const tempPixels: number[] = [];

  const runRegionBfs = (sx: number, sy: number) => {
    const startIdx = sy * SEG_W + sx;
    let qHead = 0;
    let qTail = 0;
    queueX[qTail] = sx;
    queueY[qTail] = sy;
    qTail++;
    visited[startIdx] = 1;

    let minX = sx;
    let maxX = sx;
    let minY = sy;
    let maxY = sy;
    tempPixels.length = 0;

    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let cLen = 0;
    if (useColorGuided && prevData) {
      const sp = startIdx * 4;
      sumR = prevData[sp];
      sumG = prevData[sp + 1];
      sumB = prevData[sp + 2];
      cLen = 1;
    }

    while (qHead < qTail) {
      const x = queueX[qHead];
      const y = queueY[qHead];
      qHead++;
      const idx = y * SEG_W + x;
      tempPixels.push(idx);

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (useColorGuided && prevData) {
        const cp = idx * 4;
        const cr = prevData[cp];
        const cg = prevData[cp + 1];
        const cb = prevData[cp + 2];
        const mr = sumR / cLen;
        const mg = sumG / cLen;
        const mb = sumB / cLen;

        if (x > 0) {
          const n = idx - 1;
          if (wallMap[n] === 0 && visited[n] === 0) {
            const np = n * 4;
            const nr = prevData[np];
            const ng = prevData[np + 1];
            const nb = prevData[np + 2];
            if (
              perceptualDistSq(nr, ng, nb, cr, cg, cb) <= STEP_TOL_SQ &&
              perceptualDistSq(nr, ng, nb, mr, mg, mb) <= MEAN_TOL_SQ
            ) {
              visited[n] = 1;
              sumR += nr;
              sumG += ng;
              sumB += nb;
              cLen++;
              queueX[qTail] = x - 1;
              queueY[qTail] = y;
              qTail++;
            }
          }
        }
        if (x < SEG_W - 1) {
          const n = idx + 1;
          if (wallMap[n] === 0 && visited[n] === 0) {
            const np = n * 4;
            const nr = prevData[np];
            const ng = prevData[np + 1];
            const nb = prevData[np + 2];
            if (
              perceptualDistSq(nr, ng, nb, cr, cg, cb) <= STEP_TOL_SQ &&
              perceptualDistSq(nr, ng, nb, mr, mg, mb) <= MEAN_TOL_SQ
            ) {
              visited[n] = 1;
              sumR += nr;
              sumG += ng;
              sumB += nb;
              cLen++;
              queueX[qTail] = x + 1;
              queueY[qTail] = y;
              qTail++;
            }
          }
        }
        if (y > 0) {
          const n = idx - SEG_W;
          if (wallMap[n] === 0 && visited[n] === 0) {
            const np = n * 4;
            const nr = prevData[np];
            const ng = prevData[np + 1];
            const nb = prevData[np + 2];
            if (
              perceptualDistSq(nr, ng, nb, cr, cg, cb) <= STEP_TOL_SQ &&
              perceptualDistSq(nr, ng, nb, mr, mg, mb) <= MEAN_TOL_SQ
            ) {
              visited[n] = 1;
              sumR += nr;
              sumG += ng;
              sumB += nb;
              cLen++;
              queueX[qTail] = x;
              queueY[qTail] = y - 1;
              qTail++;
            }
          }
        }
        if (y < SEG_H - 1) {
          const n = idx + SEG_W;
          if (wallMap[n] === 0 && visited[n] === 0) {
            const np = n * 4;
            const nr = prevData[np];
            const ng = prevData[np + 1];
            const nb = prevData[np + 2];
            if (
              perceptualDistSq(nr, ng, nb, cr, cg, cb) <= STEP_TOL_SQ &&
              perceptualDistSq(nr, ng, nb, mr, mg, mb) <= MEAN_TOL_SQ
            ) {
              visited[n] = 1;
              sumR += nr;
              sumG += ng;
              sumB += nb;
              cLen++;
              queueX[qTail] = x;
              queueY[qTail] = y + 1;
              qTail++;
            }
          }
        }
      } else {
        // 4-connected neighbors keep diagonal ink lines leak-proof on uncolored line art
        if (x > 0) {
          const n = idx - 1;
          if (wallMap[n] === 0 && visited[n] === 0) {
            visited[n] = 1;
            queueX[qTail] = x - 1;
            queueY[qTail] = y;
            qTail++;
          }
        }
        if (x < SEG_W - 1) {
          const n = idx + 1;
          if (wallMap[n] === 0 && visited[n] === 0) {
            visited[n] = 1;
            queueX[qTail] = x + 1;
            queueY[qTail] = y;
            qTail++;
          }
        }
        if (y > 0) {
          const n = idx - SEG_W;
          if (wallMap[n] === 0 && visited[n] === 0) {
            visited[n] = 1;
            queueX[qTail] = x;
            queueY[qTail] = y - 1;
            qTail++;
          }
        }
        if (y < SEG_H - 1) {
          const n = idx + SEG_W;
          if (wallMap[n] === 0 && visited[n] === 0) {
            visited[n] = 1;
            queueX[qTail] = x;
            queueY[qTail] = y + 1;
            qTail++;
          }
        }
      }
    }

    const area = tempPixels.length;
    if (area < effMinArea) return;

    const boxW = maxX - minX + 1;
    const boxH = maxY - minY + 1;
    // Only skip hairline 1–3px speckles and giant leaked backgrounds so EVERY real detail is colorable
    if (boxW < 4 || boxH < 4) return;
    if (area > totalPixels * 0.85) return;

    // Compute centroid lightly to prefer dead-center spots on ties
    let sumX = 0;
    let sumY = 0;
    const cStep = Math.max(1, Math.floor(area / 200));
    let cCount = 0;
    for (let k = 0; k < area; k += cStep) {
      const pIdx = tempPixels[k];
      sumX += pIdx % SEG_W;
      sumY += (pIdx / SEG_W) | 0;
      cCount++;
    }
    const centX = sumX / cCount;
    const centY = sumY / cCount;

    // Find the widest open interior spot inside this region for crisp centered labeling
    const sampleStride = Math.max(1, Math.floor(area / 180));
    let bestX = Math.round(centX);
    let bestY = Math.round(centY);
    let bestRadius = 0;
    let bestScore = -1;

    for (let k = 0; k < area; k += sampleStride) {
      const pIdx = tempPixels[k];
      const px = pIdx % SEG_W;
      const py = (pIdx / SEG_W) | 0;
      const rad = measureClearance(wallMap, px, py, 64);
      const distFromCent = Math.hypot(px - centX, py - centY);
      const score = rad - distFromCent * 0.04;
      if (score > bestScore) {
        bestScore = score;
        bestRadius = rad;
        bestX = px;
        bestY = py;
      }
    }

    if (bestRadius < effMinInnerRadius) return;

    rawRegions.push({
      area,
      minX,
      minY,
      maxX,
      maxY,
      pixels: Int32Array.from(tempPixels),
      labelX: bestX,
      labelY: bestY,
      innerRadius: bestRadius,
    });
  };

  if (useColorGuided && prevData) {
    // Pass 1: seed strictly from clean flat interiors (away from ink lines & sharp edges)
    // so anti-aliased edge pixels never steal seeds or spawn noisy fringe regions.
    for (let sy = 2; sy < SEG_H - 2; sy++) {
      const row = sy * SEG_W;
      for (let sx = 2; sx < SEG_W - 2; sx++) {
        const startIdx = row + sx;
        if (wallMap[startIdx] === 1 || visited[startIdx] === 1) continue;
        if (
          wallMap[startIdx - 1] === 1 ||
          wallMap[startIdx + 1] === 1 ||
          wallMap[startIdx - SEG_W] === 1 ||
          wallMap[startIdx + SEG_W] === 1
        ) {
          continue;
        }
        const sp = startIdx * 4;
        const sr = prevData[sp];
        const sg = prevData[sp + 1];
        const sb = prevData[sp + 2];
        const pL = (startIdx - 1) * 4;
        const pR = (startIdx + 1) * 4;
        const pT = (startIdx - SEG_W) * 4;
        const pB = (startIdx + SEG_W) * 4;
        if (
          perceptualDistSq(sr, sg, sb, prevData[pL], prevData[pL + 1], prevData[pL + 2]) > SEED_CLEAN_SQ ||
          perceptualDistSq(sr, sg, sb, prevData[pR], prevData[pR + 1], prevData[pR + 2]) > SEED_CLEAN_SQ ||
          perceptualDistSq(sr, sg, sb, prevData[pT], prevData[pT + 1], prevData[pT + 2]) > SEED_CLEAN_SQ ||
          perceptualDistSq(sr, sg, sb, prevData[pB], prevData[pB + 1], prevData[pB + 2]) > SEED_CLEAN_SQ
        ) {
          continue;
        }
        runRegionBfs(sx, sy);
      }
    }
    // Pass 2: pick up any remaining sizable flat pocket that touches thin ink walls
    for (let sy = 2; sy < SEG_H - 2; sy++) {
      const row = sy * SEG_W;
      for (let sx = 2; sx < SEG_W - 2; sx++) {
        const startIdx = row + sx;
        if (wallMap[startIdx] === 1 || visited[startIdx] === 1) continue;
        runRegionBfs(sx, sy);
      }
    }
  } else {
    for (let sy = 2; sy < SEG_H - 2; sy++) {
      const row = sy * SEG_W;
      for (let sx = 2; sx < SEG_W - 2; sx++) {
        const startIdx = row + sx;
        if (wallMap[startIdx] === 1 || visited[startIdx] === 1) continue;
        runRegionBfs(sx, sy);
      }
    }
  }

  // Keep the most prominent, satisfying regions up to the complexity cap
  rawRegions.sort((a, b) => b.area - a.area);
  const selected = rawRegions.slice(0, effMaxRegions);

  const regionIdMap = new Int32Array(totalPixels);
  regionIdMap.fill(-1);

  const paletteEntries = buildPaletteRgbEntries(palette, cfg.allowedLetters);
  const useAdaptivePhoto = Boolean(usePhotoColors && prevData && selected.length > 0);

  let effectivePalette: PaletteDef = palette;
  let photoLetters: LetterCode[] | null = null;
  let photoIsSecondary: boolean[] | null = null;
  let sampledRgbs: Array<[number, number, number]> | null = null;

  if (useAdaptivePhoto && prevData) {
    sampledRgbs = selected.map((r) => sampleRegionTrueRgb(r.pixels, prevData!, wallMap));
    const areas = selected.map((r) => r.area);
    const adaptive = buildAdaptivePhotoPalette(scene, sampledRgbs, areas);
    effectivePalette = adaptive.palette;
    photoLetters = adaptive.regionLetters;
    photoIsSecondary = adaptive.regionIsSecondary;
  }

  const regions: DiscoveredRegion[] = selected.map((r, idIdx) => {
    for (let i = 0; i < r.pixels.length; i++) {
      regionIdMap[r.pixels[i]] = idIdx;
    }

    let letter: LetterCode;
    let trueHex: string | undefined;
    if (sampledRgbs) {
      const [sr, sg, sb] = sampledRgbs[idIdx];
      trueHex = rgbToHex(sr, sg, sb);
    }
    if (photoLetters) {
      letter = photoLetters[idIdx];
    } else if (prevData) {
      const [sr, sg, sb] = sampledRgbs
        ? sampledRgbs[idIdx]
        : sampleRegionTrueRgb(r.pixels, prevData, wallMap);
      trueHex = rgbToHex(sr, sg, sb);
      letter = nearestPaletteLetter(sr, sg, sb, paletteEntries);
    } else {
      // Balanced harmonious spatial cartography assignment for uncolored maps
      const cxNorm = r.labelX / SEG_W;
      const cyNorm = r.labelY / SEG_H;
      const isOuter = r.minX <= 6 || r.maxX >= SEG_W - 7 || r.minY <= 6 || r.maxY >= SEG_H - 7;
      const h = deterministicHash(
        idIdx * 131 + Math.round(cxNorm * 100) * 17 + Math.round(cyNorm * 100) * 31
      );
      if (isOuter && r.area > 12000) {
        letter = h % 2 === 0 ? 'C' : 'D';
      } else {
        letter = cfg.allowedLetters[h % cfg.allowedLetters.length];
      }
    }

    return {
      id: idIdx,
      letter,
      area: r.area,
      labelX: r.labelX,
      labelY: r.labelY,
      innerRadius: r.innerRadius,
      minX: r.minX,
      minY: r.minY,
      maxX: r.maxX,
      maxY: r.maxY,
      pixels: r.pixels,
      isDuoSecondary: photoIsSecondary ? photoIsSecondary[idIdx] : false,
      trueHex,
    };
  });

  // For synthetic maps without full-color preview artwork, balance colors evenly.
  // For illustrated scenes with preview artwork, preserve true photo colors!
  if (!prevData) {
    const counts = new Map<LetterCode, number>();
    cfg.allowedLetters.forEach((l) => counts.set(l, 0));
    regions.forEach((r) => counts.set(r.letter, (counts.get(r.letter) ?? 0) + 1));

    const targetMin = regions.length >= cfg.allowedLetters.length * 2 ? 2 : 1;
    for (const letter of cfg.allowedLetters) {
      while ((counts.get(letter) ?? 0) < targetMin) {
        let donorLetter: LetterCode | null = null;
        let maxCount = targetMin;
        for (const [l, c] of counts.entries()) {
          if (c > maxCount) {
            maxCount = c;
            donorLetter = l;
          }
        }
        if (!donorLetter) break;
        const candidate = [...regions].reverse().find((r) => r.letter === donorLetter);
        if (!candidate) break;
        candidate.letter = letter;
        counts.set(donorLetter, maxCount - 1);
        counts.set(letter, (counts.get(letter) ?? 0) + 1);
      }
    }
  }

  // Zero-gap color-aware absorption: ensure EVERY pixel in the entire 1280x720 photo has an owner
  // by snapping unowned non-wall pixels (edge fringes & tiny pockets) to the adjacent region
  // whose true color matches closest in perceptual RGB distance!
  const fullOwnerMap = new Int32Array(regionIdMap);
  if (regions.length > 0) {
    const extraByRegion: number[][] = Array.from({ length: regions.length }, () => []);

    if (prevData && sampledRgbs && sampledRgbs.length === regions.length) {
      const regR = new Float32Array(regions.length);
      const regG = new Float32Array(regions.length);
      const regB = new Float32Array(regions.length);
      for (let i = 0; i < regions.length; i++) {
        regR[i] = sampledRgbs[i][0];
        regG[i] = sampledRgbs[i][1];
        regB[i] = sampledRgbs[i][2];
      }

      const pickClosestOwner = (idx: number, x: number, y: number): number => {
        const p = idx * 4;
        const pr = prevData![p];
        const pg = prevData![p + 1];
        const pb = prevData![p + 2];
        let bestOwner = -1;
        let bestDist = Infinity;

        const check = (n: number) => {
          const o = fullOwnerMap[n];
          if (o < 0) return;
          const d = perceptualDistSq(pr, pg, pb, regR[o], regG[o], regB[o]);
          if (d < bestDist) {
            bestDist = d;
            bestOwner = o;
          }
        };

        if (x > 0) check(idx - 1);
        if (x < SEG_W - 1) check(idx + 1);
        if (y > 0) check(idx - SEG_W);
        if (y < SEG_H - 1) check(idx + SEG_W);
        if (bestOwner < 0) {
          if (x > 0 && y > 0) check(idx - SEG_W - 1);
          if (x < SEG_W - 1 && y > 0) check(idx - SEG_W + 1);
          if (x > 0 && y < SEG_H - 1) check(idx + SEG_W - 1);
          if (x < SEG_W - 1 && y < SEG_H - 1) check(idx + SEG_W + 1);
        }
        return bestOwner;
      };

      // Wave 1: absorb ALL unowned non-wall pixels strictly by closest matching color
      let frontier: number[] = [];
      const inFrontier = new Uint8Array(totalPixels);
      for (let y = 0; y < SEG_H; y++) {
        const row = y * SEG_W;
        for (let x = 0; x < SEG_W; x++) {
          const idx = row + x;
          if (fullOwnerMap[idx] >= 0 || wallMap[idx] === 1) continue;
          const hasOwned =
            (x > 0 && fullOwnerMap[idx - 1] >= 0) ||
            (x < SEG_W - 1 && fullOwnerMap[idx + 1] >= 0) ||
            (y > 0 && fullOwnerMap[idx - SEG_W] >= 0) ||
            (y < SEG_H - 1 && fullOwnerMap[idx + SEG_W] >= 0);
          if (hasOwned) {
            inFrontier[idx] = 1;
            frontier.push(idx);
          }
        }
      }

      while (frontier.length > 0) {
        const chosenOwner = new Int32Array(frontier.length);
        for (let k = 0; k < frontier.length; k++) {
          const idx = frontier[k];
          const y = (idx / SEG_W) | 0;
          const x = idx - y * SEG_W;
          chosenOwner[k] = pickClosestOwner(idx, x, y);
        }

        const nextFrontier: number[] = [];
        for (let k = 0; k < frontier.length; k++) {
          const idx = frontier[k];
          const owner = chosenOwner[k];
          if (owner < 0) continue;
          fullOwnerMap[idx] = owner;
          if (regionIdMap[idx] < 0) {
            regionIdMap[idx] = owner;
            extraByRegion[owner].push(idx);
          }

          const y = (idx / SEG_W) | 0;
          const x = idx - y * SEG_W;
          const tryPush = (n: number) => {
            if (fullOwnerMap[n] < 0 && wallMap[n] === 0 && inFrontier[n] === 0) {
              inFrontier[n] = 1;
              nextFrontier.push(n);
            }
          };
          if (x > 0) tryPush(idx - 1);
          if (x < SEG_W - 1) tryPush(idx + 1);
          if (y > 0) tryPush(idx - SEG_W);
          if (y < SEG_H - 1) tryPush(idx + SEG_W);
        }
        frontier = nextFrontier;
      }
    }

    // Wave 2: zero-gap Voronoi expansion across ALL remaining pixels (ink walls & isolated pockets)
    const bfsQueue = new Int32Array(totalPixels);
    let bHead = 0;
    let bTail = 0;

    for (let y = 0; y < SEG_H; y++) {
      const row = y * SEG_W;
      for (let x = 0; x < SEG_W; x++) {
        const idx = row + x;
        if (fullOwnerMap[idx] < 0) continue;
        const hasEmptyNeighbor =
          (x > 0 && fullOwnerMap[idx - 1] < 0) ||
          (x < SEG_W - 1 && fullOwnerMap[idx + 1] < 0) ||
          (y > 0 && fullOwnerMap[idx - SEG_W] < 0) ||
          (y < SEG_H - 1 && fullOwnerMap[idx + SEG_W] < 0);
        if (hasEmptyNeighbor) {
          bfsQueue[bTail++] = idx;
        }
      }
    }

    while (bHead < bTail) {
      const idx = bfsQueue[bHead++];
      const owner = fullOwnerMap[idx];
      const y = (idx / SEG_W) | 0;
      const x = idx - y * SEG_W;

      if (x > 0) {
        const n = idx - 1;
        if (fullOwnerMap[n] < 0) {
          fullOwnerMap[n] = owner;
          bfsQueue[bTail++] = n;
          if (wallMap[n] === 0 && regionIdMap[n] < 0) {
            regionIdMap[n] = owner;
            extraByRegion[owner].push(n);
          }
        }
      }
      if (x < SEG_W - 1) {
        const n = idx + 1;
        if (fullOwnerMap[n] < 0) {
          fullOwnerMap[n] = owner;
          bfsQueue[bTail++] = n;
          if (wallMap[n] === 0 && regionIdMap[n] < 0) {
            regionIdMap[n] = owner;
            extraByRegion[owner].push(n);
          }
        }
      }
      if (y > 0) {
        const n = idx - SEG_W;
        if (fullOwnerMap[n] < 0) {
          fullOwnerMap[n] = owner;
          bfsQueue[bTail++] = n;
          if (wallMap[n] === 0 && regionIdMap[n] < 0) {
            regionIdMap[n] = owner;
            extraByRegion[owner].push(n);
          }
        }
      }
      if (y < SEG_H - 1) {
        const n = idx + SEG_W;
        if (fullOwnerMap[n] < 0) {
          fullOwnerMap[n] = owner;
          bfsQueue[bTail++] = n;
          if (wallMap[n] === 0 && regionIdMap[n] < 0) {
            regionIdMap[n] = owner;
            extraByRegion[owner].push(n);
          }
        }
      }
    }

    // Merge absorbed tiny pockets into each region's pixel list (label center stays untouched!)
    for (let i = 0; i < regions.length; i++) {
      const extras = extraByRegion[i];
      if (extras.length === 0) continue;
      const base = regions[i].pixels;
      const merged = new Int32Array(base.length + extras.length);
      merged.set(base, 0);
      let minX = regions[i].minX;
      let minY = regions[i].minY;
      let maxX = regions[i].maxX;
      let maxY = regions[i].maxY;
      for (let k = 0; k < extras.length; k++) {
        const pIdx = extras[k];
        merged[base.length + k] = pIdx;
        const py = (pIdx / SEG_W) | 0;
        const px = pIdx - py * SEG_W;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      regions[i].pixels = merged;
      regions[i].area = merged.length;
      regions[i].minX = minX;
      regions[i].minY = minY;
      regions[i].maxX = maxX;
      regions[i].maxY = maxY;
    }
  }

  // Pack exact original photo RGBA pixels for 100% bit-exact region painting
  let photoPixels: Uint32Array | null = null;
  if (prevData) {
    photoPixels = new Uint32Array(totalPixels);
    for (let i = 0; i < totalPixels; i++) {
      const p = i * 4;
      photoPixels[i] =
        (255 << 24) |
        (prevData[p + 2] << 16) |
        (prevData[p + 1] << 8) |
        prevData[p];
    }
  }

  // Build infinite-resolution vector SVG contour paths + exact per-region closed vector boundaries
  const { contourPathD, regionPathDs } = buildVectorContours(
    fullOwnerMap,
    regions.length,
    isColorSource
  );
  // Build continuous, unbroken vector detail ink directly from the native 1376x768 edge mask
  // (never delete pixels along region borders so every curve matches the actual photo faithfully!)
  const detailPathD = isColorSource && detailMask
    ? buildDetailVectorPath(detailMask, SEG_W, SEG_H, null)
    : !isColorSource
      ? buildDetailVectorPath(rawWall, SEG_W, SEG_H, null)
      : null;

  const hiResInk = buildHiResInkImageData(isColorSource, lineImg, contourPathD, detailPathD);

  return {
    width: SEG_W,
    height: SEG_H,
    wallMap,
    regionIdMap,
    fullOwnerMap,
    inkImageData: hiResInk,
    contourPathD,
    detailPathD,
    regionPathDs,
    regions,
    effectivePalette,
    photoPixels,
  };
}

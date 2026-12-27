import { LetterCode, PaletteDef, SceneDef, SwatchDef } from '../types';
import { ALL_LETTERS, indexToLetter } from '../data/palettes';

export const SEG_W = 1280;
export const SEG_H = 720;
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
  /** Crisp transparent-background ink line-art overlay ready to composite on top */
  inkImageData: ImageData;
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
): { palette: PaletteDef; regionLetters: LetterCode[] } {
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

  const swatches: SwatchDef[] = clusters.map((c, idx) => {
    const hex = rgbToHex(c.r, c.g, c.b);
    const lum = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
    return {
      letter: indexToLetter(idx + 1),
      name: describePhotoColor(c.r, c.g, c.b),
      hex,
      darkText: lum > 152,
    };
  });

  const regionLetters: LetterCode[] = new Array(regionRgbs.length).fill(indexToLetter(1));
  clusters.forEach((c, idx) => {
    const letter = indexToLetter(idx + 1);
    for (const mIdx of c.members) {
      regionLetters[mIdx] = letter;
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
      subtitle: `${swatches.length} true shades matched directly from the photo`,
      previewHexes: previewHexes.length > 0 ? previewHexes : ['#C24D2C', '#2A7F62', '#3B82B6', '#F4B942'],
      swatches,
    },
    regionLetters,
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

/**
 * Build a razor-sharp 2048x1152 transparent-background ink overlay directly from
 * the native high-resolution illustration so outlines stay crisp even at 500% zoom.
 */
function buildHiResInkImageData(
  isColorSource: boolean,
  lineImg: HTMLImageElement
): ImageData {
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

  if (isColorSource) {
    // High-res adaptive local darkness + color-edge extractor (for full-color scenes)
    const stride = INK_W + 1;
    const lumBuf = new Float32Array(total);
    const integral = new Float64Array(stride * (INK_H + 1));

    for (let y = 0; y < INK_H; y++) {
      let rowSum = 0;
      const rowOffset = y * INK_W;
      const intRow = (y + 1) * stride;
      const prevIntRow = y * stride;
      for (let x = 0; x < INK_W; x++) {
        const i = rowOffset + x;
        const p = i * 4;
        const lum = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2];
        lumBuf[i] = lum;
        rowSum += lum;
        integral[intRow + x + 1] = integral[prevIntRow + x + 1] + rowSum;
      }
    }

    const r = 14;
    const candidate = new Uint8Array(total);
    const inkAlpha = new Uint8Array(total);

    for (let y = 1; y < INK_H - 1; y++) {
      const y0 = Math.max(0, y - r);
      const y1 = Math.min(INK_H - 1, y + r);
      const rowOffset = y * INK_W;
      for (let x = 1; x < INK_W - 1; x++) {
        const x0 = Math.max(0, x - r);
        const x1 = Math.min(INK_W - 1, x + r);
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

        const pl = (i - 1) * 4;
        const pr = (i + 1) * 4;
        const pt = (i - INK_W) * 4;
        const pb = (i + INK_W) * 4;
        const gx =
          Math.abs(src[pr] - src[pl]) +
          Math.abs(src[pr + 1] - src[pl + 1]) +
          Math.abs(src[pr + 2] - src[pl + 2]);
        const gy =
          Math.abs(src[pb] - src[pt]) +
          Math.abs(src[pb + 1] - src[pt + 1]) +
          Math.abs(src[pb + 2] - src[pt + 2]);
        const edgeGrad = (gx + gy) * 0.5;

        const p = i * 4;
        const sat =
          Math.max(src[p], src[p + 1], src[p + 2]) -
          Math.min(src[p], src[p + 1], src[p + 2]);

        const isDarkInk = lum < 30 && sat < 45;
        const isLocalStroke = diff > 23 || (diff > 14 && lum < 105);
        const isColorBorder = edgeGrad > 110 && diff > 5;

        if (isDarkInk || isLocalStroke || isColorBorder) {
          candidate[i] = 1;
          const strength = Math.max(diff * 7.2, isDarkInk ? 255 : 0, edgeGrad * 1.55);
          inkAlpha[i] = Math.max(120, Math.min(255, Math.round(strength)));
        }
      }
    }

    for (let y = 1; y < INK_H - 1; y++) {
      const row = y * INK_W;
      for (let x = 1; x < INK_W - 1; x++) {
        const i = row + x;
        if (candidate[i] === 0) continue;
        const neighbors =
          candidate[i - 1] +
          candidate[i + 1] +
          candidate[i - INK_W] +
          candidate[i + INK_W] +
          candidate[i - INK_W - 1] +
          candidate[i - INK_W + 1] +
          candidate[i + INK_W - 1] +
          candidate[i + INK_W + 1];
        if (neighbors >= 2) {
          const p = i * 4;
          dst[p] = 28;
          dst[p + 1] = 24;
          dst[p + 2] = 20;
          dst[p + 3] = inkAlpha[i];
        }
      }
    }
    return out;
  }

  // Steep smoothstep alpha ramp removes JPEG paper tint while making ink cores pure & crisp
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const lum = 0.299 * src[p] + 0.587 * src[p + 1] + 0.114 * src[p + 2];
    if (lum < 214) {
      const t = Math.max(0, Math.min(1, (214 - lum) / (214 - 135)));
      // Smoothstep curve keeps borders crisp and anti-aliased with deep solid ink centers
      const s = t * t * (3 - 2 * t);
      dst[p] = 28;
      dst[p + 1] = 24;
      dst[p + 2] = 20;
      dst[p + 3] = Math.round(s * 255);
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
    const inkAlpha = new Uint8Array(totalPixels);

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

        // Color gradient across immediate 4-neighbors separates bright adjacent shapes
        const pl = (i - 1) * 4;
        const pr = (i + 1) * 4;
        const pt = (i - SEG_W) * 4;
        const pb = (i + SEG_W) * 4;
        const gx =
          Math.abs(srcData[pr] - srcData[pl]) +
          Math.abs(srcData[pr + 1] - srcData[pl + 1]) +
          Math.abs(srcData[pr + 2] - srcData[pl + 2]);
        const gy =
          Math.abs(srcData[pb] - srcData[pt]) +
          Math.abs(srcData[pb + 1] - srcData[pt + 1]) +
          Math.abs(srcData[pb + 2] - srcData[pt + 2]);
        const edgeGrad = (gx + gy) * 0.5;

        const p = i * 4;
        const maxC = Math.max(srcData[p], srcData[p + 1], srcData[p + 2]);
        const minC = Math.min(srcData[p], srcData[p + 1], srcData[p + 2]);
        const sat = maxC - minC;

        const isDarkInk = lum < 30 && sat < 45;
        const isLocalStroke = diff > 24 || (diff > 15 && lum < 105);
        const isColorBorder = edgeGrad > 118 && diff > 6;

        if (isDarkInk || isLocalStroke || isColorBorder) {
          candidate[i] = 1;
          const strength = Math.max(diff * 6.5, isDarkInk ? 245 : 0, edgeGrad * 1.45);
          inkAlpha[i] = Math.max(110, Math.min(255, Math.round(strength)));
        }
      }
    }

    // Despeckle isolated 1px dots (stars/grain) while preserving all connected ink outlines
    for (let y = 1; y < SEG_H - 1; y++) {
      const row = y * SEG_W;
      for (let x = 1; x < SEG_W - 1; x++) {
        const i = row + x;
        if (candidate[i] === 0) continue;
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
          id[p] = 30;
          id[p + 1] = 27;
          id[p + 2] = 24;
          id[p + 3] = inkAlpha[i];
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

  // Tune region sensitivity for direct color-photo segmentation so small authentic details
  // (lanterns, flowers, windows, roof tiles, snow rims) remain independently colorable.
  const effMinArea = useColorGuided ? Math.min(cfg.minArea, 24) : cfg.minArea;
  const effMinInnerRadius = useColorGuided ? Math.min(cfg.minInnerRadius, 1.45) : cfg.minInnerRadius;
  const effMaxRegions = useColorGuided ? Math.max(cfg.maxRegions, 900) : cfg.maxRegions;

  // Color-bounded region growing prevents leaks across un-inked edges (e.g. sky ↔ clouds,
  // snow ↔ mountain, pink petals ↔ green grass) while keeping flat shaded shapes intact.
  const STEP_TOL_SQ = 10.5 * 10.5;
  const MEAN_TOL_SQ = 19 * 19;
  const SEED_CLEAN_SQ = 7.5 * 7.5;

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
  let sampledRgbs: Array<[number, number, number]> | null = null;

  if (useAdaptivePhoto && prevData) {
    sampledRgbs = selected.map((r) => sampleRegionTrueRgb(r.pixels, prevData!, wallMap));
    const areas = selected.map((r) => r.area);
    const adaptive = buildAdaptivePhotoPalette(scene, sampledRgbs, areas);
    effectivePalette = adaptive.palette;
    photoLetters = adaptive.regionLetters;
  }

  const regions: DiscoveredRegion[] = selected.map((r, idIdx) => {
    for (let i = 0; i < r.pixels.length; i++) {
      regionIdMap[r.pixels[i]] = idIdx;
    }

    let letter: LetterCode;
    if (photoLetters) {
      letter = photoLetters[idIdx];
    } else if (prevData) {
      const [sr, sg, sb] = sampledRgbs
        ? sampledRgbs[idIdx]
        : sampleRegionTrueRgb(r.pixels, prevData, wallMap);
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

  // Replace overlay ink with crisp 3840x2160 high-resolution transparent ink layer
  const hiResInk = buildHiResInkImageData(isColorSource, lineImg);

  return {
    width: SEG_W,
    height: SEG_H,
    wallMap,
    regionIdMap,
    fullOwnerMap,
    inkImageData: hiResInk,
    regions,
    effectivePalette,
    photoPixels,
  };
}

import { LetterCode, PaletteDef, SwatchDef } from '../types';
import { indexToLetter } from './palettes';
import type {
  PureVectorScene,
  VectorDecorStroke,
  VectorGradientDef,
  VectorShape,
} from './vectorScenes';

/* -------------------------------------------------------------------------- */
/* Self-contained geometry & deterministic PRNG helpers (no circular imports) */
/* -------------------------------------------------------------------------- */

const W = 1200;
const H = 750;

type Pt = [number, number];

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function polyPath(pts: Pt[]): string {
  if (pts.length < 3) return '';
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    d += `L${r1(pts[i][0])} ${r1(pts[i][1])}`;
  }
  return `${d}Z`;
}

function rectPath(x: number, y: number, w: number, h: number, rx = 0): string {
  if (rx <= 0) return `M${r1(x)} ${r1(y)}H${r1(x + w)}V${r1(y + h)}H${r1(x)}Z`;
  const r = Math.min(rx, w / 2, h / 2);
  return `M${r1(x + r)} ${r1(y)}H${r1(x + w - r)}Q${r1(x + w)} ${r1(y)} ${r1(x + w)} ${r1(y + r)}V${r1(y + h - r)}Q${r1(x + w)} ${r1(y + h)} ${r1(x + w - r)} ${r1(y + h)}H${r1(x + r)}Q${r1(x)} ${r1(y + h)} ${r1(x)} ${r1(y + h - r)}V${r1(y + r)}Q${r1(x)} ${r1(y)} ${r1(x + r)} ${y}Z`;
}

function circlePath(cx: number, cy: number, r: number): string {
  const c = +(r * 0.55228475).toFixed(2);
  return `M${r1(cx - r)} ${r1(cy)}C${r1(cx - r)} ${r1(cy - c)} ${r1(cx - c)} ${r1(cy - r)} ${r1(cx)} ${r1(cy - r)}C${r1(cx + c)} ${r1(cy - r)} ${r1(cx + r)} ${r1(cy - c)} ${r1(cx + r)} ${r1(cy)}C${r1(cx + r)} ${r1(cy + c)} ${r1(cx + c)} ${r1(cy + r)} ${r1(cx)} ${r1(cy + r)}C${r1(cx - c)} ${r1(cy + r)} ${r1(cx - r)} ${r1(cy + c)} ${r1(cx - r)} ${r1(cy)}Z`;
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  const kx = +(rx * 0.55228475).toFixed(2);
  const ky = +(ry * 0.55228475).toFixed(2);
  return `M${r1(cx - rx)} ${r1(cy)}C${r1(cx - rx)} ${r1(cy - ky)} ${r1(cx - kx)} ${r1(cy - ry)} ${r1(cx)} ${r1(cy - ry)}C${r1(cx + kx)} ${r1(cy - ry)} ${r1(cx + rx)} ${r1(cy - ky)} ${r1(cx + rx)} ${r1(cy)}C${r1(cx + rx)} ${r1(cy + ky)} ${r1(cx + kx)} ${r1(cy + ry)} ${r1(cx)} ${r1(cy + ry)}C${r1(cx - kx)} ${r1(cy + ry)} ${r1(cx - rx)} ${r1(cy + ky)} ${r1(cx - rx)} ${r1(cy)}Z`;
}

function diamondStarPath(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: Pt[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const rad = i % 2 === 0 ? outerR : innerR;
    pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
  }
  return polyPath(pts);
}

function cypressPath(cx: number, baseY: number, w: number, h: number): string {
  const hw = w / 2;
  return [
    `M${r1(cx)} ${r1(baseY - h)}`,
    `C${r1(cx + hw * 0.72)} ${r1(baseY - h * 0.7)} ${r1(cx + hw * 1.15)} ${r1(baseY - h * 0.34)} ${r1(cx + hw * 0.75)} ${r1(baseY - h * 0.08)}`,
    `Q${r1(cx)} ${r1(baseY + 2)} ${r1(cx - hw * 0.75)} ${r1(baseY - h * 0.08)}`,
    `C${r1(cx - hw * 1.15)} ${r1(baseY - h * 0.34)} ${r1(cx - hw * 0.72)} ${r1(baseY - h * 0.7)} ${r1(cx)} ${r1(baseY - h)}Z`,
  ].join('');
}

function pinePath(cx: number, baseY: number, w: number, h: number, tiers = 4): string {
  const hw = w / 2;
  const rightPts: Pt[] = [];
  const leftPts: Pt[] = [];
  for (let i = 1; i <= tiers; i++) {
    const t = i / tiers;
    const yOut = baseY - h * (1 - t);
    const xOut = hw * (0.34 + 0.66 * t);
    rightPts.push([cx + xOut, yOut]);
    leftPts.unshift([cx - xOut, yOut]);
    if (i < tiers) {
      rightPts.push([cx + xOut * 0.56, yOut - h * 0.03]);
      leftPts.unshift([cx - xOut * 0.56, yOut - h * 0.03]);
    }
  }
  return polyPath([[cx, baseY - h], ...rightPts, ...leftPts]);
}

function cloudBandPath(cx: number, cy: number, w: number, h: number): string {
  const hw = w / 2;
  return [
    `M${r1(cx - hw)} ${r1(cy + h * 0.3)}`,
    `Q${r1(cx - hw * 0.9)} ${r1(cy - h * 0.35)} ${r1(cx - hw * 0.48)} ${r1(cy - h * 0.25)}`,
    `Q${r1(cx - hw * 0.25)} ${r1(cy - h * 0.95)} ${r1(cx + hw * 0.05)} ${r1(cy - h * 0.62)}`,
    `Q${r1(cx + hw * 0.38)} ${r1(cy - h * 0.98)} ${r1(cx + hw * 0.6)} ${r1(cy - h * 0.28)}`,
    `Q${r1(cx + hw * 0.92)} ${r1(cy - h * 0.3)} ${r1(cx + hw)} ${r1(cy + h * 0.3)}`,
    `Q${r1(cx + hw * 0.5)} ${r1(cy + h * 0.5)} ${r1(cx)} ${r1(cy + h * 0.45)}`,
    `Q${r1(cx - hw * 0.5)} ${r1(cy + h * 0.5)} ${r1(cx - hw)} ${r1(cy + h * 0.3)}Z`,
  ].join('');
}

function ribbonBandPath(top: Pt[], bottom: Pt[]): string {
  const rev = [...bottom].reverse();
  return polyPath([...top, ...rev]);
}

function leafPath(cx: number, cy: number, angleDeg: number, len: number, wid: number): string {
  const a = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const nx = -dy;
  const ny = dx;
  const tx = cx + dx * len;
  const ty = cy + dy * len;
  const mx1 = cx + dx * len * 0.48 + nx * wid;
  const my1 = cy + dy * len * 0.48 + ny * wid;
  const mx2 = cx + dx * len * 0.48 - nx * wid;
  const my2 = cy + dy * len * 0.48 - ny * wid;
  return `M${r1(cx)} ${r1(cy)}Q${r1(mx1)} ${r1(my1)} ${r1(tx)} ${r1(ty)}Q${r1(mx2)} ${r1(my2)} ${r1(cx)} ${r1(cy)}Z`;
}

function polyMetrics(pts: Pt[]): { cx: number; cy: number; size: number } {
  let area2 = 0;
  let cx = 0;
  let cy = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const cross = x0 * y1 - x1 * y0;
    area2 += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
    if (x0 < minX) minX = x0;
    if (x0 > maxX) maxX = x0;
    if (y0 < minY) minY = y0;
    if (y0 > maxY) maxY = y0;
  }
  const absA = Math.abs(area2) / 2;
  if (absA < 1) {
    cx = (minX + maxX) / 2;
    cy = (minY + maxY) / 2;
  } else {
    cx /= 3 * area2;
    cy /= 3 * area2;
  }
  const bw = Math.max(4, maxX - minX);
  const bh = Math.max(4, maxY - minY);
  const est = Math.min(Math.sqrt(Math.max(absA, 16)) * 0.34, bw * 0.32, bh * 0.48);
  const size = Math.max(4.4, Math.min(18, est));
  return { cx: r1(cx), cy: r1(cy), size: r1(size) };
}

function lumOf(hex: string): number {
  const c = hex.replace('#', '');
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

class HardSceneBuilder {
  private swatches: SwatchDef[] = [];
  private keyToLetter = new Map<string, LetterCode>();
  private keyToHex = new Map<string, string>();
  private keyToFill = new Map<string, string>();
  shapes: VectorShape[] = [];
  decorations: VectorDecorStroke[] = [];
  gradients: VectorGradientDef[] = [];

  grad(g: VectorGradientDef) {
    this.gradients.push(g);
  }

  swatch(key: string, name: string, hex: string, fillOverride?: string): LetterCode {
    const existing = this.keyToLetter.get(key);
    if (existing) return existing;
    const letter = indexToLetter(this.swatches.length + 1);
    this.swatches.push({
      letter,
      name,
      hex,
      darkText: lumOf(hex) > 152,
    });
    this.keyToLetter.set(key, letter);
    this.keyToHex.set(key, hex);
    this.keyToFill.set(key, fillOverride ?? hex);
    return letter;
  }

  add(
    swatchKey: string,
    name: string,
    d: string,
    labelX: number,
    labelY: number,
    labelSize: number,
    opts?: { strokeScale?: number; keepInkWhenDone?: boolean; fill?: string }
  ) {
    const letter = this.keyToLetter.get(swatchKey);
    const swatchHex = this.keyToHex.get(swatchKey);
    const baseFill = this.keyToFill.get(swatchKey);
    if (!letter || !swatchHex || !baseFill || !d) return;
    this.shapes.push({
      id: this.shapes.length,
      letter,
      name,
      d,
      fill: opts?.fill ?? baseFill,
      swatchHex,
      labelX: r1(labelX),
      labelY: r1(labelY),
      labelSize: r1(labelSize),
      strokeScale: opts?.strokeScale ?? 0.72,
      keepInkWhenDone: opts?.keepInkWhenDone,
    });
  }

  poly(
    swatchKey: string,
    name: string,
    pts: Pt[],
    opts?: { strokeScale?: number; keepInkWhenDone?: boolean; fill?: string }
  ) {
    if (pts.length < 3) return;
    const m = polyMetrics(pts);
    this.add(swatchKey, name, polyPath(pts), m.cx, m.cy, m.size, opts);
  }

  rect(
    swatchKey: string,
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
    rx = 0,
    opts?: { strokeScale?: number; keepInkWhenDone?: boolean; fill?: string }
  ) {
    const size = Math.max(4.4, Math.min(18, Math.min(w * 0.42, h * 0.56)));
    this.add(swatchKey, name, rectPath(x, y, w, h, rx), x + w / 2, y + h / 2, size, opts);
  }

  circle(
    swatchKey: string,
    name: string,
    cx: number,
    cy: number,
    r: number,
    opts?: { strokeScale?: number; keepInkWhenDone?: boolean; fill?: string }
  ) {
    this.add(
      swatchKey,
      name,
      circlePath(cx, cy, r),
      cx,
      cy,
      Math.max(4.2, Math.min(18, r * 0.68)),
      opts
    );
  }

  ellipse(
    swatchKey: string,
    name: string,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    opts?: { strokeScale?: number; keepInkWhenDone?: boolean; fill?: string }
  ) {
    this.add(
      swatchKey,
      name,
      ellipsePath(cx, cy, rx, ry),
      cx,
      cy,
      Math.max(4.2, Math.min(17, Math.min(rx, ry) * 0.72)),
      opts
    );
  }

  decor(d: string, strokeWidth = 1.15, opacity = 0.78, strokeColor = '#181410', fill = 'none') {
    this.decorations.push({ d, strokeWidth, opacity, strokeColor, fill });
  }

  build(
    meta: Omit<PureVectorScene, 'gradients' | 'shapes' | 'decorations' | 'palette'>
  ): PureVectorScene {
    const previewHexes = this.swatches
      .slice(0, Math.min(4, this.swatches.length))
      .map((s) => s.hex);
    return {
      ...meta,
      gradients: this.gradients,
      shapes: this.shapes,
      decorations: this.decorations,
      palette: {
        id: 'terracotta-teal',
        name: `${meta.shortTitle} Master`,
        subtitle: `${this.swatches.length} atmospheric vector shades`,
        previewHexes,
        swatches: this.swatches,
      },
    };
  }
}

/* -------------------------------------------------------------------------- */
/* Helper: build a dramatic faceted alpine mountain peak (true 3D lighting)   */
/* -------------------------------------------------------------------------- */
function addFacetedPeak(
  b: HardSceneBuilder,
  baseLeftX: number,
  peakX: number,
  baseRightX: number,
  peakY: number,
  baseY: number,
  ridgeOffsetX: number,
  subSplits: number,
  colors: {
    snowSun: string;
    snowMid: string;
    snowShade: string;
    rockSun: string;
    rockMid: string;
    rockShade: string;
  },
  name: string,
  rng: () => number,
  strokeScale = 0.62
) {
  const spine: Pt[] = [[peakX, peakY]];
  for (let i = 1; i < subSplits; i++) {
    const t = i / subSplits;
    const jitter = (rng() - 0.5) * 32;
    spine.push([
      peakX + ridgeOffsetX * t + jitter,
      peakY + (baseY - peakY) * t,
    ]);
  }
  spine.push([peakX + ridgeOffsetX, baseY]);

  const leftEdge: Pt[] = [[peakX, peakY]];
  const rightEdge: Pt[] = [[peakX, peakY]];
  for (let i = 1; i < subSplits; i++) {
    const t = i / subSplits;
    leftEdge.push([
      peakX + (baseLeftX - peakX) * t + (rng() - 0.5) * 18,
      peakY + (baseY - peakY) * t + (rng() - 0.5) * 8,
    ]);
    rightEdge.push([
      peakX + (baseRightX - peakX) * t + (rng() - 0.5) * 18,
      peakY + (baseY - peakY) * t + (rng() - 0.5) * 8,
    ]);
  }
  leftEdge.push([baseLeftX, baseY]);
  rightEdge.push([baseRightX, baseY]);

  for (let i = 0; i < subSplits; i++) {
    const isUpper = i < Math.ceil(subSplits * 0.58);
    const isTop = i === 0;
    if (isTop) {
      b.poly(colors.snowSun, `${name} sunlit crown`, [leftEdge[0], spine[1], leftEdge[1]], {
        strokeScale,
      });
      b.poly(colors.snowShade, `${name} shaded crown`, [rightEdge[0], rightEdge[1], spine[1]], {
        strokeScale,
      });
      continue;
    }

    // Left sunlit shoulder split into 2 crisp facets
    const lm: Pt = [
      (leftEdge[i][0] + spine[i][0] + leftEdge[i + 1][0] + spine[i + 1][0]) / 4 + (rng() - 0.5) * 12,
      (leftEdge[i][1] + spine[i + 1][1]) / 2,
    ];
    b.poly(
      isUpper ? colors.snowSun : colors.rockSun,
      `${name} lit facet`,
      [leftEdge[i], spine[i], lm, leftEdge[i + 1]],
      { strokeScale }
    );
    b.poly(
      isUpper ? colors.snowMid : colors.rockMid,
      `${name} crest facet`,
      [spine[i], spine[i + 1], leftEdge[i + 1], lm],
      { strokeScale }
    );

    // Right shaded shoulder split into 2 crisp facets
    const rm: Pt = [
      (spine[i][0] + rightEdge[i][0] + spine[i + 1][0] + rightEdge[i + 1][0]) / 4 + (rng() - 0.5) * 12,
      (spine[i][1] + rightEdge[i + 1][1]) / 2,
    ];
    b.poly(
      isUpper ? colors.snowShade : colors.rockMid,
      `${name} cool ridge`,
      [spine[i], rightEdge[i], rm, spine[i + 1]],
      { strokeScale }
    );
    b.poly(
      isUpper ? colors.rockMid : colors.rockShade,
      `${name} deep shadow face`,
      [rightEdge[i], rightEdge[i + 1], spine[i + 1], rm],
      { strokeScale }
    );
  }
}

/* -------------------------------------------------------------------------- */
/* 1. ALPINE EMERALD LAKE (Master Pure Vector HD Scenery)                     */
/* -------------------------------------------------------------------------- */
function buildAlpineLakeMaster(): PureVectorScene {
  const b = new HardSceneBuilder();
  const rng = makeRng(104729);

  // Gradients for subtle luminous atmosphere once painted
  b.grad({
    id: 'alp-sky-top',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#27598F' },
      { offset: '100%', color: '#4B88BE' },
    ],
  });
  b.grad({
    id: 'alp-sky-warm',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#9BD0EE' },
      { offset: '100%', color: '#F6DFC4' },
    ],
  });
  b.grad({
    id: 'alp-lake-grad',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#2D8C8F' },
      { offset: '55%', color: '#1E6974' },
      { offset: '100%', color: '#144954' },
    ],
  });

  // 24 Natural atmospheric Alpine colors
  b.swatch('skyZenith', 'Alpine Zenith', '#356BA3', 'url(#alp-sky-top)');
  b.swatch('skyMid', 'Glacier Sky', '#5F9DD0');
  b.swatch('skyPale', 'Crisp Horizon', '#9BD0EE');
  b.swatch('skyWarm', 'Dawn Glow', '#F5D5B2', 'url(#alp-sky-warm)');
  b.swatch('sunGold', 'Morning Sun', '#FFF3C4');
  b.swatch('cloudLit', 'Cloud Cream', '#FCF6EB');
  b.swatch('cloudShade', 'Cloud Slate', '#C6D4E5');
  b.swatch('distPeak', 'Distant Mist', '#839FBC');
  b.swatch('snowSun', 'Sunlit Snow', '#FDF9F2');
  b.swatch('snowMid', 'Fresh Snow', '#E5EEF5');
  b.swatch('snowShade', 'Glacial Blue', '#A4BFD6');
  b.swatch('rockSun', 'Warm Granite', '#8E8882');
  b.swatch('rockMid', 'Alpine Slate', '#5F6E7D');
  b.swatch('rockShade', 'Deep Crag', '#384654');
  b.swatch('pineMist', 'Misty Pine', '#4E7A74');
  b.swatch('pineMid', 'Spruce Green', '#2E5D4E');
  b.swatch('pineDeep', 'Shadow Pine', '#183C31');
  b.swatch('lakeLight', 'Aqua Shimmer', '#64B9BA');
  b.swatch('lakeMid', 'Emerald Lake', '#267C82', 'url(#alp-lake-grad)');
  b.swatch('lakeDeep', 'Abyssal Teal', '#144954');
  b.swatch('meadow', 'Alpine Meadow', '#678C4A');
  b.swatch('meadowLit', 'Sunlit Moss', '#8FB158');
  b.swatch('woodLit', 'Cedar Plank', '#B37B4E');
  b.swatch('woodDark', 'Weathered Timber', '#6B442A');
  b.swatch('flowerPop', 'Alpine Poppy', '#DE5644');
  b.swatch('flowerLupine', 'Wild Lupine', '#7A67C2');

  // 1. Multi-band dawn sky
  b.rect('skyZenith', 'Zenith sky', 0, 0, W, 118, 0, { strokeScale: 0.6 });
  b.poly('skyMid', 'Upper sky sweep', [[0, 108], [420, 92], [860, 114], [W, 96], [W, 206], [0, 212]], { strokeScale: 0.6 });
  b.poly('skyPale', 'Mid horizon sky', [[0, 198], [320, 184], [740, 196], [W, 180], [W, 276], [0, 282]], { strokeScale: 0.6 });
  b.poly('skyWarm', 'Dawn horizon band', [[0, 266], [420, 248], [880, 262], [W, 250], [W, 355], [0, 355]], { strokeScale: 0.6 });

  // Sun halo rings behind central saddle
  b.circle('skyWarm', 'Outer sun halo', 762, 168, 92, { strokeScale: 0.55 });
  b.circle('sunGold', 'Inner sun glow', 762, 168, 56, { strokeScale: 0.55 });
  b.circle('cloudLit', 'Morning sun disc', 762, 168, 30, { strokeScale: 0.55 });

  // Sculpted altocumulus clouds (lit tops + cool slate bottoms)
  const clouds: Array<[number, number, number, number]> = [
    [140, 88, 170, 40],
    [350, 118, 195, 44],
    [560, 74, 152, 34],
    [940, 92, 186, 42],
    [1098, 146, 150, 34],
    [220, 176, 140, 28],
    [905, 182, 164, 30],
    [480, 168, 118, 24],
  ];
  clouds.forEach(([cx, cy, w, h], i) => {
    b.add('cloudLit', `Cloud crown ${i + 1}`, cloudBandPath(cx, cy, w, h), cx, cy - h * 0.12, Math.max(6, h * 0.36), {
      strokeScale: 0.55,
    });
    b.ellipse('cloudShade', `Cloud base ${i + 1}`, cx + w * 0.04, cy + h * 0.25, w * 0.42, h * 0.16, {
      strokeScale: 0.5,
    });
  });

  // 2. Distant misty mountain ridge
  const distPeaks: Pt[] = [
    [0, 360], [60, 265], [150, 295], [275, 224], [385, 276],
    [515, 212], [625, 268], [762, 232], [870, 270], [990, 218], [1110, 255], [W, 228], [W, 388], [0, 388],
  ];
  b.poly('distPeak', 'Distant alpine range', distPeaks, { strokeScale: 0.55 });
  // Mist facets on far ridge
  b.poly('snowShade', 'Far ridge frost left', [[275, 224], [240, 268], [322, 284]], { strokeScale: 0.5 });
  b.poly('snowShade', 'Far ridge frost mid', [[515, 212], [468, 266], [568, 272]], { strokeScale: 0.5 });
  b.poly('snowShade', 'Far ridge frost right', [[990, 218], [942, 268], [1044, 270]], { strokeScale: 0.5 });

  // 3. Dramatic 3-plane faceted Swiss Alps (dozens of crisp triangular facets!)
  const alpColors = {
    snowSun: 'snowSun',
    snowMid: 'snowMid',
    snowShade: 'snowShade',
    rockSun: 'rockSun',
    rockMid: 'rockMid',
    rockShade: 'rockShade',
  };
  addFacetedPeak(b, -40, 185, 435, 118, 412, 28, 4, alpColors, 'West Glacier Peak', rng, 0.58);
  addFacetedPeak(b, 775, 1025, 1260, 104, 414, -36, 4, alpColors, 'East Crown Peak', rng, 0.58);
  addFacetedPeak(b, 260, 565, 865, 76, 424, -18, 5, alpColors, 'Grand Matterhorn', rng, 0.56);
  addFacetedPeak(b, 610, 818, 1015, 162, 422, 16, 4, alpColors, 'Sunburst Horn', rng, 0.58);
  addFacetedPeak(b, 65, 315, 515, 216, 426, -14, 3, alpColors, 'Timber Ridge Spur', rng, 0.58);

  // Scree & snowbank aprons above tree line
  b.poly('rockMid', 'Talus apron left', [[0, 392], [180, 355], [340, 386], [420, 425], [0, 430]], { strokeScale: 0.55 });
  b.poly('rockSun', 'Talus apron center', [[410, 405], [590, 378], [760, 396], [820, 432], [410, 432]], { strokeScale: 0.55 });
  b.poly('rockShade', 'Talus apron right', [[785, 402], [980, 352], [W, 380], [W, 434], [785, 434]], { strokeScale: 0.55 });

  // 4. Multi-depth sub-alpine spruce forest (3 ridge layers, ~54 detailed trees)
  const ridgeBg: Pt[] = [[0, 438], [0, 398], [160, 382], [320, 396], [480, 408], [640, 400], [820, 392], [980, 376], [W, 388], [W, 438]];
  b.poly('pineMist', 'Distant forest slope', ridgeBg, { strokeScale: 0.55 });

  // Back ridge misty spruces
  for (let i = 0; i < 20; i++) {
    const cx = 18 + i * 62 + (rng() - 0.5) * 20;
    const baseY = 432 + (rng() - 0.5) * 10;
    const h = 44 + rng() * 32;
    const w = 22 + rng() * 14;
    b.add(i % 3 === 0 ? 'pineMid' : 'pineMist', `Distant spruce ${i + 1}`, pinePath(cx, baseY, w, h, 3), cx, baseY - h * 0.34, Math.max(4.5, w * 0.25), {
      strokeScale: 0.5,
    });
  }

  // Mid ridge spruce cluster framing left and right banks
  for (let i = 0; i < 16; i++) {
    const isLeft = i < 8;
    const cx = isLeft ? 14 + i * 44 + (rng() - 0.5) * 12 : 828 + (i - 8) * 48 + (rng() - 0.5) * 12;
    const baseY = 448 + (isLeft ? (7 - i) * 3.5 : (i - 8) * 3.5) + (rng() - 0.5) * 8;
    const h = 64 + rng() * 44;
    const w = 32 + rng() * 16;
    b.add(i % 2 === 0 ? 'pineMid' : 'pineDeep', `Mid spruce ${i + 1}`, pinePath(cx, baseY, w, h, 4), cx, baseY - h * 0.32, Math.max(5.2, w * 0.22), {
      strokeScale: 0.52,
    });
  }

  // 5. Glacial Emerald Mirror Lake (horizon bands + reflections + shimmer ribbons)
  b.rect('lakeMid', 'Emerald glacial basin', 0, 434, W, 198, 0, { strokeScale: 0.55 });
  b.poly('lakeLight', 'Upper mirror band', [[0, 434], [W, 434], [W, 476], [0, 480]], { strokeScale: 0.5 });
  b.poly('lakeDeep', 'Deep foreground lake', [[0, 548], [380, 536], [790, 550], [W, 534], [W, 640], [0, 640]], { strokeScale: 0.52 });

  // Reflected mountain silhouettes inside the lake
  b.poly('snowShade', 'Reflected Matterhorn snow', [[395, 444], [565, 556], [735, 444]], { strokeScale: 0.48 });
  b.poly('rockMid', 'Reflected Matterhorn shadow', [[565, 556], [735, 444], [648, 444]], { strokeScale: 0.48 });
  b.poly('snowMid', 'Reflected sunlit horn', [[680, 444], [818, 520], [925, 444]], { strokeScale: 0.48 });
  b.poly('pineDeep', 'Reflected left forest', [[0, 440], [320, 440], [280, 492], [180, 480], [90, 502], [0, 484]], { strokeScale: 0.48 });
  b.poly('pineDeep', 'Reflected right forest', [[860, 440], [W, 440], [W, 492], [1080, 478], [975, 496], [890, 474]], { strokeScale: 0.48 });

  // Horizontal perspective water shimmer bars
  for (let i = 0; i < 16; i++) {
    const wy = 452 + i * 10.5;
    const ww = 66 + rng() * 140;
    const wx = 120 + rng() * 960;
    b.rect(
      i % 3 === 0 ? 'sunGold' : 'lakeLight',
      `Lake ripple ${i + 1}`,
      wx - ww / 2,
      wy,
      ww,
      4.5 + (i > 8 ? 2 : 0),
      2,
      { strokeScale: 0.45 }
    );
  }

  // 6. Timber boathouse pier & moored wooden rowboat
  const pilings = [225, 290, 355, 420];
  pilings.forEach((px, i) => {
    b.rect('woodDark', `Pier piling ${i + 1}`, px, 514, 14, 52 + (i % 2) * 8, 2, { strokeScale: 0.55 });
    b.rect('woodLit', `Pier cap ${i + 1}`, px - 2, 492, 18, 16, 2, { strokeScale: 0.55 });
  });
  // Pier planks in perspective
  b.poly('woodLit', 'Pier walkway deck', [[120, 510], [452, 504], [468, 522], [100, 540]], { strokeScale: 0.55 });
  b.poly('woodDark', 'Pier shadow side', [[100, 540], [468, 522], [468, 534], [100, 554]], { strokeScale: 0.55 });
  // Individual plank divisions
  for (let i = 0; i < 6; i++) {
    const px = 148 + i * 50;
    b.decor(`M${px} 510L${px - 10} 538`, 1.0, 0.65, '#3E2616');
  }
  // Pier lantern post
  b.rect('woodDark', 'Lantern post', 432, 456, 8, 52, 1, { strokeScale: 0.52 });
  b.rect('sunGold', 'Pier lantern glow', 428, 444, 16, 14, 3, { strokeScale: 0.52, keepInkWhenDone: true });

  // Moored wooden rowboat
  b.poly('woodDark', 'Rowboat outer hull', [[498, 536], [620, 532], [656, 516], [642, 548], [588, 560], [514, 554]], { strokeScale: 0.55 });
  b.poly('woodLit', 'Rowboat gunwale rim', [[498, 536], [568, 524], [656, 516], [620, 532], [534, 542]], { strokeScale: 0.55 });
  b.poly('rockShade', 'Rowboat interior seat', [[532, 536], [586, 528], [608, 534], [548, 544]], { strokeScale: 0.52 });
  b.poly('lakeDeep', 'Boat water shadow', [[506, 558], [646, 552], [634, 568], [520, 570]], { strokeScale: 0.45 });
  b.decor('M554 532L518 576M602 530L648 564', 2.2, 0.85, '#6B442A');

  // 7. Foreground mossy rocky meadows & wildflower banks
  b.poly('meadow', 'Left meadow slope', [[0, 562], [185, 552], [350, 588], [468, 668], [390, 750], [0, 750]], { strokeScale: 0.58 });
  b.poly('meadowLit', 'Sunlit left grass patch', [[0, 594], [190, 582], [325, 626], [240, 682], [0, 668]], { strokeScale: 0.54 });
  b.poly('meadow', 'Right rocky shore', [[660, 636], [835, 576], [1020, 560], [W, 548], [W, 750], [595, 750]], { strokeScale: 0.58 });
  b.poly('meadowLit', 'Sunlit right terrace', [[745, 626], [960, 584], [W, 588], [W, 650], [835, 676]], { strokeScale: 0.54 });
  b.poly('rockSun', 'Curving pebble shore path', [[385, 750], [452, 652], [585, 630], [728, 646], [662, 750]], { strokeScale: 0.55 });
  b.poly('rockMid', 'Path shadow edge', [[418, 680], [552, 656], [685, 670], [648, 702], [442, 708]], { strokeScale: 0.52 });

  // Sculpted foreground boulders (faceted lit/shaded stone)
  const boulders: Array<[number, number, number, number]> = [
    [98, 686, 86, 48],
    [258, 704, 62, 34],
    [885, 692, 92, 52],
    [1082, 676, 84, 48],
    [762, 656, 48, 28],
    [352, 628, 42, 24],
    [998, 616, 46, 26],
  ];
  boulders.forEach(([bx, by, rx, ry], i) => {
    b.poly(
      'rockSun',
      `Boulder top ${i + 1}`,
      [[bx - rx * 0.9, by + ry * 0.2], [bx - rx * 0.55, by - ry * 0.72], [bx + rx * 0.35, by - ry * 0.85], [bx + rx * 0.15, by + ry * 0.1]],
      { strokeScale: 0.55 }
    );
    b.poly(
      'rockMid',
      `Boulder face ${i + 1}`,
      [[bx + rx * 0.35, by - ry * 0.85], [bx + rx * 0.94, by + ry * 0.18], [bx + rx * 0.4, by + ry * 0.76], [bx + rx * 0.15, by + ry * 0.1]],
      { strokeScale: 0.55 }
    );
    b.poly(
      'rockShade',
      `Boulder base ${i + 1}`,
      [[bx - rx * 0.9, by + ry * 0.2], [bx + rx * 0.15, by + ry * 0.1], [bx + rx * 0.4, by + ry * 0.76], [bx - rx * 0.62, by + ry * 0.72]],
      { strokeScale: 0.55 }
    );
  });

  // Dramatic tall foreground spruces framing edges
  const fgTrees: Array<[number, number, number, number]> = [
    [28, 668, 86, 238],
    [104, 622, 64, 178],
    [1172, 658, 92, 248],
    [1092, 618, 62, 168],
  ];
  fgTrees.forEach(([cx, by, w, h], i) => {
    b.add(i % 2 === 0 ? 'pineDeep' : 'pineMid', `Hero spruce ${i + 1}`, pinePath(cx, by, w, h, 5), cx, by - h * 0.28, 8.5, {
      strokeScale: 0.58,
    });
  });

  // 34 sculpted alpine wildflowers (poppies, lupines & sunlit daisies)
  for (let i = 0; i < 34; i++) {
    const onLeft = i < 18;
    const fx = onLeft ? 24 + rng() * 340 : 790 + rng() * 375;
    const fy = 612 + rng() * 116;
    const kind = i % 3;
    if (kind === 0) {
      b.circle('flowerPop', `Alpine poppy ${i + 1}`, fx, fy, 7 + rng() * 3.5, { strokeScale: 0.48 });
      b.circle('sunGold', `Poppy heart ${i + 1}`, fx, fy, 2.8, { strokeScale: 0.42, keepInkWhenDone: true });
    } else if (kind === 1) {
      b.ellipse('flowerLupine', `Wild lupine ${i + 1}`, fx, fy - 4, 5.5, 11.5, { strokeScale: 0.48 });
    } else {
      b.circle('cloudLit', `Alpine daisy ${i + 1}`, fx, fy, 6.5 + rng() * 2.5, { strokeScale: 0.48 });
      b.circle('sunGold', `Daisy eye ${i + 1}`, fx, fy, 2.5, { strokeScale: 0.42, keepInkWhenDone: true });
    }
    b.decor(`M${r1(fx)} ${r1(fy + 4)}L${r1(fx + (rng() - 0.5) * 4)} ${r1(fy + 22)}`, 1.0, 0.72, '#1E4632');
  }

  // Fine soaring eagles + subtle granite hatch lines
  b.decor('M418 142Q430 132 442 142Q454 132 466 142M482 122Q491 115 500 122Q509 115 518 122M884 150Q892 143 900 150Q908 143 916 150', 1.4, 0.82, '#24313E');
  b.decor('M520 598H624M240 578H318M760 584H842M462 612H546M890 520H982', 0.9, 0.45, '#DFF6F6');

  return b.build({
    id: 'vec-hard-alpine',
    title: 'Alpine Emerald Lake',
    shortTitle: 'Alpine Lake',
    subtitle: 'Faceted Swiss peaks, mirror lake, pier rowboat & alpine wildflower meadow',
    description: 'Extra-hard Master pure-vector mountain panorama with multi-plane faceted snow peaks, layered spruce forests, wooden pier, rowboat reflections, and wildflower banks. Razor-sharp at 2000% zoom.',
    difficulty: 'Master',
  });
}

/* -------------------------------------------------------------------------- */
/* 2. AMALFI CLIFFSIDE SUNSET (Master Pure Vector HD Scenery)                 */
/* -------------------------------------------------------------------------- */
function buildAmalfiSunsetMaster(): PureVectorScene {
  const b = new HardSceneBuilder();
  const rng = makeRng(281533);

  b.grad({
    id: 'ama-sky',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#39467A' },
      { offset: '45%', color: '#B55B6E' },
      { offset: '100%', color: '#F9AD6A' },
    ],
  });
  b.grad({
    id: 'ama-sea',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#2F658D' },
      { offset: '100%', color: '#143354' },
    ],
  });

  // 24 Mediterranean Golden-Hour colors
  b.swatch('skyDusk', 'Dusk Indigo', '#3A477C', 'url(#ama-sky)');
  b.swatch('skyPlum', 'Sunset Plum', '#8E5377');
  b.swatch('skyRose', 'Coral Rose', '#D97268');
  b.swatch('skyApricot', 'Golden Apricot', '#F6A566');
  b.swatch('skyGold', 'Horizon Amber', '#FCD383');
  b.swatch('sunCore', 'Setting Sun', '#FFF6D4');
  b.swatch('cliffLit', 'Limestone Sun', '#C8986E');
  b.swatch('cliffMid', 'Coastal Rock', '#926A54');
  b.swatch('cliffShade', 'Cliff Shadow', '#5A4143');
  b.swatch('oliveLit', 'Lemon Terrace', '#7FA14A');
  b.swatch('cypress', 'Cypress Green', '#274E3D');
  b.swatch('villaCream', 'Villa Cream', '#FAF0DC');
  b.swatch('villaLemon', 'Amalfi Lemon', '#F4D066');
  b.swatch('villaCoral', 'Sunset Coral', '#E78A6E');
  b.swatch('villaPeach', 'Warm Apricot', '#F0B37F');
  b.swatch('villaShade', 'Cool Stucco', '#B59AA6');
  b.swatch('roofTerra', 'Terracotta Roof', '#B9543B');
  b.swatch('domeCobalt', 'Majolica Blue', '#2F6399');
  b.swatch('windowGlow', 'Amber Window', '#FFE58F');
  b.swatch('windowDark', 'Arch Shadow', '#362A36');
  b.swatch('seaMid', 'Tyrrhenian Sea', '#255982', 'url(#ama-sea)');
  b.swatch('seaDeep', 'Deep Cove', '#143354');
  b.swatch('seaLight', 'Wave Crest', '#5A90B5');
  b.swatch('bougain', 'Bougainvillea', '#D93B77');

  // 1. Multi-band sunset sky
  b.rect('skyDusk', 'Twilight zenith', 0, 0, W, 102, 0, { strokeScale: 0.55 });
  b.poly('skyPlum', 'Upper dusk band', [[0, 96], [340, 86], [780, 104], [W, 88], [W, 186], [0, 194]], { strokeScale: 0.55 });
  b.poly('skyRose', 'Coral twilight', [[0, 182], [440, 168], [860, 190], [W, 174], [W, 282], [0, 290]], { strokeScale: 0.55 });
  b.poly('skyApricot', 'Apricot glow', [[0, 276], [400, 258], [840, 278], [W, 262], [W, 382], [0, 392]], { strokeScale: 0.55 });
  b.poly('skyGold', 'Horizon amber wash', [[0, 370], [W, 360], [W, 488], [0, 488]], { strokeScale: 0.55 });

  // Radiant setting sun + halos on right horizon
  b.circle('skyGold', 'Sun outer bloom', 918, 344, 128, { strokeScale: 0.5 });
  b.circle('skyApricot', 'Sun mid halo', 918, 344, 88, { strokeScale: 0.5 });
  b.circle('sunCore', 'Setting sun orb', 918, 344, 48, { strokeScale: 0.5 });

  // Wispy rose/apricot cirrus ribbons
  const cirrus: Array<[number, number, number, number]> = [
    [260, 86, 220, 24],
    [620, 118, 250, 26],
    [980, 82, 210, 22],
    [810, 188, 225, 22],
    [1045, 214, 190, 20],
    [480, 224, 180, 20],
  ];
  cirrus.forEach(([cx, cy, w, h], i) => {
    b.add(i % 2 === 0 ? 'skyApricot' : 'skyRose', `Sunset cloud ${i + 1}`, cloudBandPath(cx, cy, w, h), cx, cy, 6.2, {
      strokeScale: 0.48,
    });
  });

  // 2. Dramatic tiered coastal mountain & cliff strata plunging to the sea
  b.poly('cliffShade', 'Distant headland silhouette', [[540, 482], [685, 366], [820, 412], [908, 482]], { strokeScale: 0.52 });
  b.poly('cliffMid', 'Upper coastal ridge', [[0, 88], [160, 122], [310, 198], [462, 272], [612, 372], [682, 488], [0, 488]], { strokeScale: 0.55 });
  b.poly('cliffLit', 'Sunlit rock cliff face', [[0, 268], [182, 286], [358, 358], [520, 424], [648, 488], [0, 488]], { strokeScale: 0.55 });
  b.poly('cliffShade', 'Sea cliff base ledges', [[0, 428], [165, 420], [342, 444], [520, 466], [680, 488], [0, 502]], { strokeScale: 0.55 });

  // Lush terrace greenery bands tucked along cliff steps
  const terraces: Pt[][] = [
    [[0, 152], [188, 174], [244, 214], [0, 210]],
    [[148, 226], [342, 246], [398, 292], [126, 278]],
    [[34, 304], [290, 326], [332, 376], [22, 366]],
    [[298, 352], [532, 384], [588, 434], [286, 422]],
    [[480, 422], [662, 456], [684, 492], [472, 486]],
  ];
  terraces.forEach((pts, i) => {
    b.poly(i % 2 === 0 ? 'oliveLit' : 'cypress', `Lemon terrace ${i + 1}`, pts, { strokeScale: 0.52 });
  });

  // 3. Clustered cliffside Italian village (28 individual villas + roofs + windows!)
  const wallKeys = ['villaCream', 'villaLemon', 'villaCoral', 'villaPeach'];
  const villas: Array<[number, number, number, number, number]> = [
    // [x, y, w, h, colorIdx]
    [22, 168, 48, 46, 0],
    [76, 178, 44, 44, 1],
    [126, 192, 52, 48, 2],
    [186, 212, 44, 40, 3],
    [238, 226, 48, 44, 0],
    [296, 244, 44, 42, 1],
    [32, 232, 56, 52, 2],
    [94, 242, 48, 48, 0],
    [152, 256, 54, 48, 1],
    [214, 268, 46, 44, 3],
    [268, 282, 52, 48, 2],
    [328, 294, 48, 44, 0],
    [384, 312, 48, 44, 1],
    [438, 330, 46, 42, 2],
    [48, 312, 58, 54, 3],
    [116, 326, 54, 50, 0],
    [180, 336, 52, 48, 2],
    [244, 350, 56, 48, 1],
    [310, 358, 50, 46, 3],
    [370, 370, 54, 48, 0],
    [432, 384, 50, 46, 1],
    [492, 396, 52, 46, 2],
    [552, 412, 48, 44, 3],
    [608, 434, 46, 40, 0],
    [82, 396, 62, 56, 1],
    [156, 408, 58, 52, 2],
    [226, 420, 54, 48, 0],
    [302, 428, 56, 46, 3],
  ];

  villas.forEach(([x, y, w, h, cIdx], i) => {
    const shadeW = Math.round(w * 0.28);
    const roofH = 11 + (i % 3) * 2;
    // Pitched terracotta roof
    b.poly('roofTerra', `Villa roof ${i + 1}`, [[x - 4, y + 2], [x + w * 0.5, y - roofH], [x + w + 4, y + 2]], {
      strokeScale: 0.5,
    });
    // Sunlit front facade
    b.rect(wallKeys[cIdx], `Villa front ${i + 1}`, x, y, w - shadeW, h, 0, { strokeScale: 0.5 });
    // Shaded side wall
    b.rect('villaShade', `Villa side ${i + 1}`, x + w - shadeW, y, shadeW, h, 0, { strokeScale: 0.5 });
    // Warm glowing or dark arched windows
    const cols = w >= 52 ? 2 : 1;
    for (let c = 0; c < cols; c++) {
      const wx = x + 6 + c * 15;
      const wy = y + 9;
      const lit = (i + c) % 2 === 0;
      b.rect(
        lit ? 'windowGlow' : 'windowDark',
        `Villa window ${i + 1}-${c + 1}`,
        wx,
        wy,
        8,
        11,
        2,
        { strokeScale: 0.45, keepInkWhenDone: true }
      );
      if (h >= 46) {
        b.rect(
          !lit ? 'windowGlow' : 'windowDark',
          `Villa lower win ${i + 1}-${c + 1}`,
          wx,
          wy + 19,
          8,
          12,
          2,
          { strokeScale: 0.45, keepInkWhenDone: true }
        );
      }
    }
  });

  // Iconic ribbed Majolica church cupola dome overlooking the bay
  b.rect('villaCream', 'Church bell tower', 392, 412, 54, 62, 0, { strokeScale: 0.52 });
  b.rect('windowDark', 'Belfry arch', 411, 424, 16, 22, 7, { strokeScale: 0.48, keepInkWhenDone: true });
  b.poly('domeCobalt', 'Majolica dome left', [[390, 412], [419, 374], [419, 412]], { strokeScale: 0.5 });
  b.poly('villaLemon', 'Majolica dome rib', [[419, 374], [435, 386], [435, 412], [419, 412]], { strokeScale: 0.5 });
  b.poly('domeCobalt', 'Majolica dome right', [[435, 386], [449, 412], [435, 412]], { strokeScale: 0.5 });
  b.circle('sunCore', 'Dome finial lantern', 419, 369, 5, { strokeScale: 0.45 });

  // Sculpted Italian cypress trees tucked across the hillside
  const cypresses: Array<[number, number, number, number]> = [
    [18, 224, 16, 48], [176, 244, 14, 42], [292, 286, 15, 44], [376, 336, 16, 48],
    [486, 376, 14, 40], [546, 418, 16, 46], [70, 384, 18, 52], [218, 396, 15, 42],
    [354, 424, 16, 48], [472, 456, 17, 50], [588, 468, 15, 44], [642, 482, 14, 38],
  ];
  cypresses.forEach(([cx, by, w, h], i) => {
    b.add('cypress', `Cypress tree ${i + 1}`, cypressPath(cx, by, w, h), cx, by - h * 0.45, Math.max(4.4, w * 0.28), {
      strokeScale: 0.5,
    });
  });

  // 4. Sparkling Tyrrhenian sunset sea + golden reflection staircase
  b.rect('seaMid', 'Sunset sea surface', 0, 486, W, 264, 0, { strokeScale: 0.52 });
  b.poly('seaLight', 'Upper bay sheen', [[0, 486], [W, 486], [W, 536], [0, 540]], { strokeScale: 0.48 });
  b.poly('seaDeep', 'Deep foreground sea', [[0, 616], [420, 602], [820, 622], [W, 604], [W, 750], [0, 750]], { strokeScale: 0.5 });

  // Shimmering sunset reflection bars directly beneath sun (x=918)
  for (let i = 0; i < 18; i++) {
    const wy = 492 + i * 13.5;
    const spread = 24 + i * 9.5 + (rng() - 0.5) * 18;
    const key = i < 6 ? 'sunCore' : i < 12 ? 'skyGold' : 'skyApricot';
    b.rect(key, `Sun sea sparkle ${i + 1}`, 918 - spread / 2, wy, spread, 5.2 + (i > 10 ? 2 : 0), 2.5, {
      strokeScale: 0.42,
    });
  }

  // Soft sea wave ribbons across the left cove
  for (let i = 0; i < 10; i++) {
    const wy = 516 + i * 21;
    const wx = 40 + rng() * 560;
    const ww = 72 + rng() * 110;
    b.rect('seaLight', `Bay wave ${i + 1}`, wx, wy, ww, 4.5, 2, { strokeScale: 0.42 });
  }

  // Coastal rocky sea stacks & foam rims on bottom left
  b.poly('cliffShade', 'Left cove boulders', [[0, 520], [110, 496], [195, 526], [140, 558], [0, 560]], { strokeScale: 0.52 });
  b.poly('villaCream', 'Shoreline sea foam', [[0, 560], [140, 556], [210, 528], [228, 536], [150, 570], [0, 572]], { strokeScale: 0.45 });

  // 3 Crisp Mediterranean sailboats
  const boats: Array<[number, number, number]> = [
    [688, 548, 0.92],
    [822, 588, 1.15],
    [548, 634, 1.3],
  ];
  boats.forEach(([bx, by, sc], i) => {
    const hw = 26 * sc;
    const hh = 11 * sc;
    b.poly('roofTerra', `Sailboat hull ${i + 1}`, [[bx - hw, by], [bx + hw, by], [bx + hw * 0.72, by + hh], [bx - hw * 0.72, by + hh]], {
      strokeScale: 0.48,
    });
    b.poly('villaCream', `Mainsail ${i + 1}`, [[bx - 2 * sc, by - 44 * sc], [bx - 2 * sc, by - 2 * sc], [bx + 20 * sc, by - 2 * sc]], {
      strokeScale: 0.48,
    });
    b.poly('skyGold', `Jib sail ${i + 1}`, [[bx - 4 * sc, by - 36 * sc], [bx - 22 * sc, by - 2 * sc], [bx - 4 * sc, by - 2 * sc]], {
      strokeScale: 0.48,
    });
  });

  // 5. Foreground stone terrace & cascading bougainvillea pergola framing bottom-right
  b.poly('villaPeach', 'Terrace parapet wall', [[760, 750], [820, 668], [W, 650], [W, 750]], { strokeScale: 0.55 });
  b.poly('villaCream', 'Terrace stone coping', [[808, 658], [W, 638], [W, 654], [818, 672]], { strokeScale: 0.52 });
  b.rect('villaCream', 'Pergola pillar left', 1126, 290, 28, 368, 2, { strokeScale: 0.55 });
  b.rect('villaShade', 'Pergola pillar shade', 1154, 290, 14, 368, 0, { strokeScale: 0.52 });
  b.poly('cliffShade', 'Pergola wood beam', [[960, 260], [W, 240], [W, 268], [954, 286]], { strokeScale: 0.52 });

  // Cascading vines & 28 bright bougainvillea blossom clusters
  for (let i = 0; i < 28; i++) {
    const isTop = i < 16;
    const fx = isTop ? 980 + rng() * 212 : 1030 + rng() * 162;
    const fy = isTop ? 236 + rng() * 116 : 340 + rng() * 276;
    b.add(i % 3 === 0 ? 'oliveLit' : 'cypress', `Pergola leaf ${i + 1}`, leafPath(fx + 6, fy + 6, -40 + rng() * 160, 20, 7), fx + 8, fy + 6, 4.8, {
      strokeScale: 0.44,
    });
    b.circle('bougain', `Bougainvillea ${i + 1}`, fx, fy, 8 + rng() * 6, { strokeScale: 0.46 });
  }

  // Sea birds gliding across the dusk sky
  b.decor('M520 156Q530 148 540 156Q550 148 560 156M612 184Q620 177 628 184Q636 177 644 184M738 258Q746 252 754 258Q762 252 770 258', 1.4, 0.78, '#2C2230');

  return b.build({
    id: 'vec-hard-amalfi',
    title: 'Amalfi Cliffside Sunset',
    shortTitle: 'Amalfi Sunset',
    subtitle: '28 stacked Italian villas, Majolica dome, cypress cliffs & golden sunset sea',
    description: 'Extra-hard Master pure-vector Mediterranean coast with stacked pastel villas, tiled church cupola, golden sea reflection staircase, sailboats, and bougainvillea pergola. Zero blur at 2000% zoom.',
    difficulty: 'Master',
  });
}

/* -------------------------------------------------------------------------- */
/* 3. EMERALD VALLEY WATERFALL (Master Pure Vector HD Scenery)                */
/* -------------------------------------------------------------------------- */
function buildWaterfallMaster(): PureVectorScene {
  const b = new HardSceneBuilder();
  const rng = makeRng(441097);

  b.grad({
    id: 'wf-sky',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#8ED8E3' },
      { offset: '100%', color: '#FCF3D1' },
    ],
  });
  b.grad({
    id: 'wf-cascade',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#DDF8FF' },
      { offset: '55%', color: '#7CD3E3' },
      { offset: '100%', color: '#EFFCFF' },
    ],
  });
  b.grad({
    id: 'wf-pool',
    kind: 'radial',
    cx: '50%', cy: '38%', r: '62%',
    stops: [
      { offset: '0%', color: '#76E0D6' },
      { offset: '58%', color: '#289997' },
      { offset: '100%', color: '#14585D' },
    ],
  });

  // 24 Rainforest Canyon colors
  b.swatch('skyGlow', 'Sunlit Gorge Sky', '#C8F0EE', 'url(#wf-sky)');
  b.swatch('sunBeam', 'Misty Sunbeam', '#FAF3CF');
  b.swatch('rockLit', 'Sandstone Rim', '#A99071');
  b.swatch('rockMid', 'Basalt Cliff', '#6C6660');
  b.swatch('rockShade', 'Canyon Shadow', '#3A3A3D');
  b.swatch('rockDeep', 'Chasm Slate', '#22262B');
  b.swatch('canopyMist', 'Misty Jungle', '#598D7E');
  b.swatch('mossLit', 'Sunlit Moss', '#91BC50');
  b.swatch('leafBright', 'Tropical Lime', '#6BA344');
  b.swatch('leafMid', 'Rainforest Green', '#3B7843');
  b.swatch('leafDeep', 'Deep Canopy', '#1B492D');
  b.swatch('waterFoam', 'Waterfall Foam', '#F5FDFF');
  b.swatch('waterCascade', 'Cascade Aqua', '#89D9E6', 'url(#wf-cascade)');
  b.swatch('waterPool', 'Emerald Pool', '#2BA19E', 'url(#wf-pool)');
  b.swatch('waterDeep', 'Lagoon Depth', '#15595E');
  b.swatch('mistCloud', 'Waterfall Mist', '#E6F9FA');
  b.swatch('rbRed', 'Rainbow Coral', '#F07167');
  b.swatch('rbGold', 'Rainbow Amber', '#F7C96B');
  b.swatch('rbMint', 'Rainbow Mint', '#7AD19D');
  b.swatch('rbBlue', 'Rainbow Aqua', '#5DAEDB');
  b.swatch('logLit', 'Cedar Bark', '#8C623E');
  b.swatch('logDark', 'Mossy Log', '#4E3422');
  b.swatch('flowerHib', 'Hibiscus Red', '#E24E5B');
  b.swatch('flowerLotus', 'Lotus Pink', '#F49BB4');

  // 1. Misty canyon sky & sunlit rays
  b.rect('skyGlow', 'Gorge zenith sky', 0, 0, W, 240, 0, { strokeScale: 0.55 });
  b.poly('sunBeam', 'Sunbeam ray left', [[490, 0], [585, 0], [450, 290], [320, 290]], { strokeScale: 0.45 });
  b.poly('sunBeam', 'Sunbeam ray right', [[625, 0], [728, 0], [648, 310], [512, 310]], { strokeScale: 0.45 });

  // Distant hazy jungle canyon crest
  b.poly('canopyMist', 'Distant jungle ridge', [[280, 148], [410, 118], [520, 134], [655, 116], [790, 136], [920, 148], [920, 260], [280, 260]], {
    strokeScale: 0.5,
  });

  // 2. Towering multi-faceted basalt canyon walls (left & right gorge cliffs)
  const addCliffColumn = (x: number, y: number, w: number, h: number, side: 'L' | 'R', idx: number) => {
    const step = 12;
    b.poly(
      side === 'L' ? 'rockLit' : 'rockMid',
      `Basalt face ${side}${idx}`,
      [[x, y], [x + w * 0.62, y + step], [x + w * 0.58, y + h], [x, y + h - 8]],
      { strokeScale: 0.52 }
    );
    b.poly(
      side === 'L' ? 'rockShade' : 'rockDeep',
      `Basalt shadow ${side}${idx}`,
      [[x + w * 0.62, y + step], [x + w, y], [x + w, y + h], [x + w * 0.58, y + h]],
      { strokeScale: 0.52 }
    );
    b.poly(
      idx % 2 === 0 ? 'mossLit' : 'leafBright',
      `Moss shelf ${side}${idx}`,
      [[x - 4, y + 6], [x + w * 0.5, y - 10], [x + w + 4, y + 6], [x + w * 0.5, y + 18]],
      { strokeScale: 0.48 }
    );
  };

  // Left gorge wall
  for (let i = 0; i < 6; i++) {
    const cx = i * 74 - 16;
    const topY = 18 + i * 32 + (rng() - 0.5) * 18;
    addCliffColumn(cx, topY, 82, 560 - topY, 'L', i + 1);
  }
  // Right gorge wall
  for (let i = 0; i < 6; i++) {
    const cx = 744 + i * 74;
    const topY = 180 - i * 28 + (rng() - 0.5) * 18;
    addCliffColumn(cx, topY, 84, 560 - topY, 'R', i + 1);
  }

  // Central mossy rock ledges splitting the waterfall into 3 dramatic tiers
  b.poly('rockMid', 'Upper cascade rock lip', [[416, 168], [588, 152], [758, 166], [768, 224], [410, 224]], { strokeScale: 0.52 });
  b.poly('mossLit', 'Upper ledge moss', [[424, 160], [580, 146], [748, 160], [728, 178], [444, 178]], { strokeScale: 0.48 });
  b.poly('rockDeep', 'Mid plunge cavern rock', [[512, 266], [642, 250], [678, 344], [500, 350]], { strokeScale: 0.52 });
  b.poly('rockShade', 'Mid shelf left ledge', [[422, 316], [512, 304], [526, 356], [412, 356]], { strokeScale: 0.5 });
  b.poly('mossLit', 'Rock island moss cap', [[516, 256], [634, 242], [656, 268], [508, 274]], { strokeScale: 0.48 });

  // 3. Tiered Cascading Waterfall Veils (multiple curving whitewater ribbons)
  const cascadeStrips: Array<[Pt[], string, string]> = [
    [[[468, 168], [534, 168], [516, 332], [442, 332]], 'waterFoam', 'Upper veil left'],
    [[[534, 168], [608, 166], [596, 260], [518, 266]], 'waterCascade', 'Upper veil center'],
    [[[608, 166], [692, 166], [716, 342], [652, 344]], 'waterFoam', 'Upper veil right'],
    [[[432, 334], [504, 334], [486, 514], [392, 514]], 'waterFoam', 'Main drop outer left'],
    [[[504, 334], [568, 336], [564, 520], [486, 518]], 'waterCascade', 'Main drop inner left'],
    [[[568, 336], [656, 336], [672, 520], [564, 520]], 'waterFoam', 'Main drop center roar'],
    [[[656, 336], [734, 338], [768, 512], [672, 518]], 'waterCascade', 'Main drop outer right'],
  ];
  cascadeStrips.forEach(([pts, key, name]) => {
    b.poly(key, name, pts, { strokeScale: 0.46 });
  });

  // 4. Emerald Plunge Pool + Depth Bands + Ripple Collars
  b.poly('waterDeep', 'Lagoon deep base', [[0, 518], [W, 518], [W, 750], [0, 750]], { strokeScale: 0.52 });
  b.ellipse('waterPool', 'Emerald plunge basin', 588, 566, 372, 74, { strokeScale: 0.5 });
  b.ellipse('waterCascade', 'Pool foam collar', 588, 532, 232, 34, { strokeScale: 0.46 });
  b.ellipse('waterPool', 'Mid stream swirl', 586, 654, 420, 68, { strokeScale: 0.48 });

  // Billowing mist puffs rising from the waterfall base
  const mistPuffs: Array<[number, number, number, number]> = [
    [438, 502, 56, 26], [516, 494, 68, 32], [608, 498, 72, 34],
    [694, 496, 64, 30], [762, 506, 54, 24], [556, 520, 62, 22], [648, 522, 58, 22],
  ];
  mistPuffs.forEach(([mx, my, rx, ry], i) => {
    b.ellipse('mistCloud', `Waterfall mist ${i + 1}`, mx, my, rx, ry, { strokeScale: 0.44 });
  });

  // Delicate 4-band arched rainbow prism curving across the mist
  const rbBands: Array<[string, number, number]> = [
    ['rbRed', 216, 198],
    ['rbGold', 198, 180],
    ['rbMint', 180, 162],
    ['rbBlue', 162, 144],
  ];
  rbBands.forEach(([key, rOut, rIn], i) => {
    const cx = 594;
    const cy = 516;
    const pts: Pt[] = [];
    for (let s = 0; s <= 12; s++) {
      const a = Math.PI + (Math.PI * s) / 12;
      pts.push([cx + Math.cos(a) * rOut, cy + Math.sin(a) * (rOut * 0.72)]);
    }
    for (let s = 12; s >= 0; s--) {
      const a = Math.PI + (Math.PI * s) / 12;
      pts.push([cx + Math.cos(a) * rIn, cy + Math.sin(a) * (rIn * 0.72)]);
    }
    b.poly(key, `Rainbow band ${i + 1}`, pts, { strokeScale: 0.42 });
  });

  // Canopy clusters enriched with layered backlit foliage & sunlit ridge tufts
  const canopyClusters: Array<[number, number, number, string]> = [
    [68, 42, 76, 'leafDeep'], [152, 68, 66, 'leafMid'], [246, 52, 58, 'leafBright'],
    [332, 96, 54, 'mossLit'], [404, 128, 44, 'leafMid'], [104, 196, 62, 'leafMid'],
    [1132, 48, 82, 'leafDeep'], [1038, 72, 68, 'leafMid'], [948, 62, 58, 'leafBright'],
    [862, 108, 52, 'mossLit'], [782, 140, 44, 'leafMid'], [1096, 208, 64, 'leafDeep'],
    [46, 368, 70, 'leafDeep'], [128, 408, 58, 'leafMid'], [1148, 378, 74, 'leafDeep'], [1052, 426, 56, 'leafMid'],
    [194, 142, 46, 'leafBright'], [278, 174, 42, 'mossLit'], [982, 162, 48, 'leafBright'], [896, 196, 40, 'mossLit'],
    [52, 266, 54, 'leafMid'], [1142, 272, 58, 'leafMid'], [216, 316, 48, 'leafDeep'], [964, 318, 50, 'leafDeep'],
  ];
  canopyClusters.forEach(([cx, cy, r, key], i) => {
    b.ellipse(key, `Rainforest crown ${i + 1}`, cx, cy, r, r * 0.62, { strokeScale: 0.48 });
  });

  // Layered canyon rock strata ledges flanking waterfall
  for (let i = 0; i < 18; i++) {
    const isLeft = i < 9;
    const rx = isLeft ? 18 + (i % 3) * 116 + rng() * 30 : 776 + ((i - 9) % 3) * 124 + rng() * 26;
    const ry = 160 + Math.floor((isLeft ? i : i - 9) / 3) * 112 + rng() * 28;
    const rw = 46 + rng() * 32;
    const rh = 18 + rng() * 14;
    b.poly(
      i % 2 === 0 ? 'rockLit' : 'rockShade',
      `Strata ledge ${i + 1}`,
      [[rx, ry], [rx + rw, ry - 4], [rx + rw * 0.9, ry + rh], [rx + 6, ry + rh + 2]],
      { strokeScale: 0.46 }
    );
  }

  // Cascade whitewater foam chevrons & shimmering pool ripple rings
  for (let i = 0; i < 20; i++) {
    const fx = 426 + rng() * 316;
    const fy = 200 + rng() * 304;
    b.rect(i % 2 === 0 ? 'waterFoam' : 'mistCloud', `Cascade crest ${i + 1}`, fx, fy, 12 + rng() * 18, 18 + rng() * 26, 5, {
      strokeScale: 0.4,
    });
  }
  for (let i = 0; i < 18; i++) {
    const rx = 250 + rng() * 680;
    const ry = 552 + rng() * 158;
    b.ellipse(i % 3 === 0 ? 'waterFoam' : 'waterCascade', `Pool ripple ${i + 1}`, rx, ry, 24 + rng() * 36, 4.5 + rng() * 3.5, {
      strokeScale: 0.4,
    });
  }

  // Submerged smooth creek pebbles along the clear emerald shallows
  for (let i = 0; i < 18; i++) {
    const px = 220 + rng() * 760;
    const py = 636 + rng() * 98;
    b.ellipse(i % 2 === 0 ? 'rockMid' : 'rockLit', `Creek pebble ${i + 1}`, px, py, 10 + rng() * 12, 6 + rng() * 5, {
      strokeScale: 0.42,
    });
  }

  // Hanging cliffside vine leaf clusters
  for (let i = 0; i < 24; i++) {
    const isLeft = i < 12;
    const vx = isLeft ? 228 + (i % 3) * 58 + rng() * 18 : 802 + ((i - 12) % 3) * 58 + rng() * 18;
    const vy = 44 + (i % 4) * 52 + rng() * 18;
    b.add(i % 2 === 0 ? 'leafBright' : 'mossLit', `Hanging vine leaf ${i + 1}`, leafPath(vx, vy, isLeft ? 68 : 112, 34, 11), vx, vy + 14, 4.8, {
      strokeScale: 0.42,
    });
  }

  // Stepping-stone creek boulders & river pebbles
  const stones: Array<[number, number, number, number]> = [
    [396, 672, 48, 22], [492, 694, 42, 18], [588, 676, 52, 24],
    [684, 704, 46, 20], [292, 642, 66, 28], [892, 650, 74, 32],
    [140, 624, 92, 44], [1072, 628, 86, 42],
  ];
  stones.forEach(([sx, sy, rx, ry], i) => {
    b.ellipse(i % 2 === 0 ? 'rockMid' : 'rockLit', `Stepping stone ${i + 1}`, sx, sy, rx, ry, { strokeScale: 0.5 });
    b.ellipse('mossLit', `Stone moss cap ${i + 1}`, sx - rx * 0.14, sy - ry * 0.46, rx * 0.56, ry * 0.28, { strokeScale: 0.45 });
  });

  // Fallen mossy log on right bank
  b.poly('logDark', 'Fallen log underside', [[790, 608], [1180, 566], [1192, 608], [798, 648]], { strokeScale: 0.52 });
  b.poly('logLit', 'Fallen log sunlit bark', [[792, 594], [1180, 552], [1182, 576], [794, 616]], { strokeScale: 0.5 });
  b.ellipse('logLit', 'Log cut ring end', 792, 622, 14, 24, { strokeScale: 0.5 });

  // 34 sculpted foreground fern fronds & tropical flowers
  for (let i = 0; i < 20; i++) {
    const isLeft = i < 10;
    const fx = isLeft ? 20 + (i % 5) * 44 : 968 + ((i - 10) % 5) * 44;
    const fy = isLeft ? 648 + Math.floor(i / 5) * 52 : 644 + Math.floor((i - 10) / 5) * 52;
    const ang = isLeft ? -62 + rng() * 58 : -118 - rng() * 58;
    b.add(
      i % 3 === 0 ? 'mossLit' : i % 2 === 0 ? 'leafBright' : 'leafMid',
      `Fern frond ${i + 1}`,
      leafPath(fx, fy, ang, 78 + rng() * 34, 15 + rng() * 6),
      fx + Math.cos((ang * Math.PI) / 180) * 38,
      fy + Math.sin((ang * Math.PI) / 180) * 38,
      6.4,
      { strokeScale: 0.46 }
    );
  }

  for (let i = 0; i < 14; i++) {
    const onPool = i >= 8;
    const bx = onPool ? 310 + rng() * 540 : i < 4 ? 38 + rng() * 200 : 940 + rng() * 210;
    const by = onPool ? 592 + rng() * 56 : 648 + rng() * 78;
    b.circle(onPool ? 'flowerLotus' : 'flowerHib', `Tropical bloom ${i + 1}`, bx, by, 7.5 + rng() * 3.5, {
      strokeScale: 0.45,
    });
    b.circle('sunBeam', `Bloom stamen ${i + 1}`, bx, by, 2.8, { strokeScale: 0.4, keepInkWhenDone: true });
  }

  // Hanging jungle vines & waterfall spray streaks
  b.decor('M260 0Q252 96 266 184M314 0Q326 88 308 164M886 0Q874 102 894 188M942 0Q956 92 938 176', 1.7, 0.72, '#1D442C');
  b.decor('M472 204V308M508 192V292M678 194V312M482 362V476M544 368V484M618 358V486M696 362V478', 1.3, 0.65, '#FFFFFF');

  return b.build({
    id: 'vec-hard-waterfall',
    title: 'Emerald Valley Waterfall',
    shortTitle: 'Valley Waterfall',
    subtitle: 'Tiered canyon falls, basalt walls, rainbow mist & rainforest fern lagoon',
    description: 'Extra-hard Master pure-vector tropical waterfall with faceted basalt gorge cliffs, sunlit rays, mist rainbow prism, stepping-stone creek, mossy fallen log, and lush ferns. Crisp at 2000% zoom.',
    difficulty: 'Master',
  });
}

/* -------------------------------------------------------------------------- */
/* 4. NORTHERN LIGHTS FJORD (Master Pure Vector HD Scenery)                   */
/* -------------------------------------------------------------------------- */
function buildAuroraFjordMaster(): PureVectorScene {
  const b = new HardSceneBuilder();
  const rng = makeRng(793111);

  b.grad({
    id: 'aur-sky',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#0B1633' },
      { offset: '55%', color: '#142F52' },
      { offset: '100%', color: '#1E5268' },
    ],
  });
  b.grad({
    id: 'aur-ribbon',
    kind: 'linear',
    x1: '0%', y1: '100%', x2: '0%', y2: '0%',
    stops: [
      { offset: '0%', color: '#3FF5B8' },
      { offset: '48%', color: '#2AC7D8' },
      { offset: '82%', color: '#8A5CF0' },
      { offset: '100%', color: '#DF64B4' },
    ],
  });
  b.grad({
    id: 'aur-fjord',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#19405C' },
      { offset: '55%', color: '#0F2A45' },
      { offset: '100%', color: '#08182C' },
    ],
  });

  // 22 Arctic Night colors
  b.swatch('skyAbyss', 'Arctic Night', '#0B1733', 'url(#aur-sky)');
  b.swatch('skyIndigo', 'Polar Indigo', '#163156');
  b.swatch('skyHorizon', 'Fjord Glow', '#235A70');
  b.swatch('auroraMint', 'Aurora Mint', '#4FF5BE');
  b.swatch('auroraCyan', 'Polar Aqua', '#33BFD8');
  b.swatch('auroraViolet', 'Aurora Violet', '#8C62EC');
  b.swatch('auroraPink', 'Solar Magenta', '#DA6AB8');
  b.swatch('starWhite', 'Arctic Star', '#FAFDFC');
  b.swatch('snowMoon', 'Moonlit Snow', '#E6F2FA');
  b.swatch('snowBlue', 'Glacier Drift', '#A2C2DC');
  b.swatch('rockLight', 'Frost Granite', '#5D748D');
  b.swatch('rockDark', 'Fjord Basalt', '#253347');
  b.swatch('pineFrost', 'Frosted Pine', '#275956');
  b.swatch('pineNight', 'Midnight Spruce', '#143336');
  b.swatch('cabinRed', 'Nordic Red', '#B93E36');
  b.swatch('cabinShade', 'Oxblood Wall', '#762321');
  b.swatch('winAmber', 'Cabin Glow', '#FFCA63');
  b.swatch('winGold', 'Lantern Core', '#FFF0AD');
  b.swatch('woodPier', 'Frost Timber', '#634A3C');
  b.swatch('fjordMid', 'Icy Fjord', '#184260', 'url(#aur-fjord)');
  b.swatch('fjordDeep', 'Deep Fjord', '#091A30');
  b.swatch('iceFloe', 'Drift Ice', '#C5DFED');

  // 1. Multi-band midnight arctic sky
  b.rect('skyAbyss', 'Polar zenith sky', 0, 0, W, 162, 0, { strokeScale: 0.55 });
  b.poly('skyIndigo', 'Mid polar sky', [[0, 152], [440, 134], [860, 156], [W, 140], [W, 290], [0, 298]], { strokeScale: 0.55 });
  b.poly('skyHorizon', 'Teal horizon glow', [[0, 286], [W, 276], [W, 438], [0, 438]], { strokeScale: 0.52 });

  // Crisp glowing arctic moon
  b.circle('snowBlue', 'Moon halo', 1038, 86, 46, { strokeScale: 0.45 });
  b.circle('starWhite', 'Arctic moon disc', 1038, 86, 26, { strokeScale: 0.45 });

  // 2. Flowing Multi-Ribbon Aurora Borealis Curtains (vertical faceted shimmer folds!)
  const addAuroraRibbon = (
    pts: Array<[number, number, number]>, // [x, bottomY, height]
    ribbonName: string,
    useGrad: boolean
  ) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0, h0] = pts[i];
      const [x1, y1, h1] = pts[i + 1];
      const top0: Pt = [x0 + 18, y0 - h0];
      const top1: Pt = [x1 + 18, y1 - h1];
      const mid0: Pt = [x0 + 9, y0 - h0 * 0.48];
      const mid1: Pt = [x1 + 9, y1 - h1 * 0.48];
      const hi0: Pt = [x0 + 14, y0 - h0 * 0.78];
      const hi1: Pt = [x1 + 14, y1 - h1 * 0.78];
      // Mint lower curtain fold
      b.poly(
        i % 3 === 0 ? 'auroraMint' : 'auroraCyan',
        `${ribbonName} fold ${i + 1}`,
        [[x0, y0], [x1, y1], mid1, mid0],
        { strokeScale: 0.42, fill: useGrad && i % 2 === 0 ? 'url(#aur-ribbon)' : undefined }
      );
      // Violet mid shimmer fold
      b.poly('auroraViolet', `${ribbonName} violet ${i + 1}`, [mid0, mid1, hi1, hi0], { strokeScale: 0.4 });
      // Magenta crown tip
      b.poly('auroraPink', `${ribbonName} crown ${i + 1}`, [hi0, hi1, top1, top0], { strokeScale: 0.38 });
    }
  };

  addAuroraRibbon(
    [
      [20, 232, 92], [116, 198, 118], [218, 176, 132], [326, 206, 116],
      [438, 184, 134], [548, 154, 128], [662, 168, 116], [768, 148, 96],
    ],
    'Upper aurora',
    true
  );
  addAuroraRibbon(
    [
      [402, 266, 86], [504, 244, 108], [612, 224, 118], [728, 250, 106],
      [842, 222, 112], [956, 238, 94], [1072, 264, 72],
    ],
    'Lower aurora',
    false
  );

  // 38 crisp arctic stars in upper sky + shimmering zenith aurora ribbon
  for (let i = 0; i < 48; i++) {
    const sx = 24 + rng() * 1152;
    const sy = 16 + rng() * 188;
    if (Math.hypot(sx - 1038, sy - 86) < 62) continue;
    const r = i % 5 === 0 ? 6.5 : 3.2;
    b.add('starWhite', `Polar star ${i + 1}`, i % 5 === 0 ? diamondStarPath(sx, sy, r, r * 0.35) : circlePath(sx, sy, r), sx, sy, 4.2, {
      strokeScale: 0.36,
    });
  }

  // 3. Jagged snow-covered Lofoten fjord peaks (faceted 3D moonlight relief)
  const fjordColors = {
    snowSun: 'snowMoon',
    snowMid: 'snowBlue',
    snowShade: 'rockLight',
    rockSun: 'rockLight',
    rockMid: 'rockDark',
    rockShade: 'fjordDeep',
  };
  addFacetedPeak(b, -40, 210, 480, 196, 454, 22, 4, fjordColors, 'West Lofoten Peak', rng, 0.54);
  addFacetedPeak(b, 710, 960, 1260, 178, 454, -24, 4, fjordColors, 'East Fjord Horn', rng, 0.54);
  addFacetedPeak(b, 320, 560, 810, 246, 454, -16, 4, fjordColors, 'Mirror Fjord Spire', rng, 0.54);

  // 4. Mirror-still Icy Fjord Water + Aurora & Window Reflections
  b.rect('fjordMid', 'Icy fjord water', 0, 452, W, 298, 0, { strokeScale: 0.5 });
  b.poly('fjordDeep', 'Deep foreground fjord', [[0, 598], [460, 586], [860, 608], [W, 590], [W, 750], [0, 750]], { strokeScale: 0.5 });

  // Reflected aurora ribbons shimmering on the dark fjord
  for (let i = 0; i < 12; i++) {
    const wy = 468 + i * 16;
    const wx = 190 + (i % 4) * 145 + Math.sin(i * 0.9) * 48;
    const ww = 128 + rng() * 90;
    b.rect(
      i % 3 === 0 ? 'auroraMint' : i % 3 === 1 ? 'auroraCyan' : 'auroraViolet',
      `Aurora reflection ${i + 1}`,
      wx,
      wy,
      ww,
      6.5,
      3,
      { strokeScale: 0.38 }
    );
  }

  // Floating icy drift floes & moonlit fjord sparkle ripples
  const floes: Array<[number, number, number, number]> = [
    [418, 668, 56, 12], [534, 704, 68, 14], [646, 650, 48, 10], [748, 686, 52, 11],
    [352, 718, 42, 9], [684, 726, 46, 10], [826, 628, 38, 8], [488, 616, 40, 8],
  ];
  floes.forEach(([fx, fy, rx, ry], i) => {
    b.ellipse('iceFloe', `Drift ice floe ${i + 1}`, fx, fy, rx, ry, { strokeScale: 0.45 });
  });
  for (let i = 0; i < 16; i++) {
    const sx = 120 + rng() * 940;
    const sy = 468 + rng() * 210;
    b.rect(i % 2 === 0 ? 'auroraMint' : 'snowBlue', `Fjord glint ${i + 1}`, sx, sy, 28 + rng() * 44, 4.2, 2, {
      strokeScale: 0.36,
    });
  }

  // 5. Iconic Nordic red rorbuer fisherman cabins on stilts (left & right cove)
  const addRorbu = (x: number, y: number, w: number, h: number, idx: number) => {
    // Timber stilts plunging into fjord
    for (let p = 0; p < 4; p++) {
      const px = x + 6 + p * ((w - 18) / 3);
      b.rect('woodPier', `Cabin stilt ${idx}-${p + 1}`, px, y + h, 7, 36, 1, { strokeScale: 0.48 });
    }
    const shadeW = Math.round(w * 0.32);
    // Warm crimson front + deep oxblood shadow gable
    b.rect('cabinRed', `Rorbu cabin ${idx}`, x, y, w - shadeW, h, 0, { strokeScale: 0.5 });
    b.rect('cabinShade', `Rorbu gable ${idx}`, x + w - shadeW, y, shadeW, h, 0, { strokeScale: 0.5 });
    // Snow-laden pitched roof
    b.poly('snowMoon', `Snow roof ${idx}`, [[x - 8, y + 3], [x + w * 0.48, y - 28], [x + w + 8, y + 3], [x + w + 4, y + 10], [x - 4, y + 10]], {
      strokeScale: 0.5,
    });
    // Glowing candlelit amber windows + reflections directly below
    const cols = w >= 88 ? 2 : 1;
    for (let c = 0; c < cols; c++) {
      const wx = x + 12 + c * 28;
      const wy = y + 18;
      b.rect('winAmber', `Cabin window ${idx}-${c + 1}`, wx, wy, 15, 18, 2, { strokeScale: 0.46, keepInkWhenDone: true });
      b.rect('winGold', `Window core ${idx}-${c + 1}`, wx + 3, wy + 3, 9, 10, 1, { strokeScale: 0.4 });
      // Vertical golden water shimmer streak
      b.rect('winAmber', `Window reflection ${idx}-${c + 1}`, wx + 1, y + h + 38, 13, 38, 3, { strokeScale: 0.4 });
    }
  };

  addRorbu(118, 434, 96, 56, 1);
  addRorbu(224, 424, 108, 62, 2);
  addRorbu(338, 438, 76, 50, 3);
  addRorbu(846, 436, 98, 56, 4);
  addRorbu(956, 428, 104, 58, 5);

  // Wooden dock & moored dory on foreground left
  b.poly('woodPier', 'Snowy pier deck', [[0, 560], [298, 548], [326, 578], [0, 606]], { strokeScale: 0.52 });
  b.poly('snowBlue', 'Pier snow drift', [[0, 560], [298, 548], [284, 562], [0, 576]], { strokeScale: 0.48 });
  b.rect('woodPier', 'Pier lamp post', 278, 488, 8, 72, 1, { strokeScale: 0.48 });
  b.circle('winGold', 'Warm dock lamp', 282, 484, 11, { strokeScale: 0.46, keepInkWhenDone: true });
  b.poly('cabinRed', 'Moored dory hull', [[298, 610], [418, 604], [446, 588], [428, 624], [324, 628]], { strokeScale: 0.5 });

  // 6. Snowy rocky shoreline banks & frosted arctic spruces
  b.poly('snowBlue', 'Left snowbank', [[0, 588], [180, 608], [348, 668], [260, 750], [0, 750]], { strokeScale: 0.52 });
  b.poly('snowMoon', 'Left sunlit drift', [[0, 616], [190, 646], [240, 704], [0, 696]], { strokeScale: 0.48 });
  b.poly('snowBlue', 'Right snowbank', [[842, 750], [926, 626], [1082, 574], [W, 566], [W, 750]], { strokeScale: 0.52 });
  b.poly('snowMoon', 'Right sunlit drift', [[956, 644], [1110, 594], [W, 598], [W, 678], [912, 706]], { strokeScale: 0.48 });

  // Foreground shoreline granite boulders with snow caps
  const rocks: Array<[number, number, number, number]> = [
    [98, 706, 78, 40], [238, 720, 56, 28], [978, 708, 84, 42], [1116, 682, 68, 36],
  ];
  rocks.forEach(([rx, ry, rw, rh], i) => {
    b.ellipse('rockDark', `Shore rock ${i + 1}`, rx, ry, rw, rh, { strokeScale: 0.5 });
    b.ellipse('snowMoon', `Rock snow cap ${i + 1}`, rx - 6, ry - rh * 0.48, rw * 0.72, rh * 0.34, { strokeScale: 0.45 });
  });

  // Frosted arctic spruce silhouettes framing both banks
  const spruces: Array<[number, number, number, number]> = [
    [34, 628, 72, 198], [92, 574, 52, 146], [420, 466, 32, 76], [456, 468, 26, 62],
    [814, 468, 28, 66], [1162, 616, 82, 224], [1088, 568, 58, 162], [1048, 514, 42, 114],
  ];
  spruces.forEach(([cx, by, w, h], i) => {
    b.add(i % 2 === 0 ? 'pineNight' : 'pineFrost', `Arctic spruce ${i + 1}`, pinePath(cx, by, w, h, 4), cx, by - h * 0.32, Math.max(5.2, w * 0.2), {
      strokeScale: 0.5,
    });
  });

  // Crisp cabin window mullions & gentle fjord ripple hairlines
  b.decor('M152 452V470M144 461H160M254 442V460M246 451H262M878 454V472M870 463H886', 1.0, 0.78, '#4F1E18');
  b.decor('M52 512H164M492 508H620M718 524H824M148 548H246M928 534H1026', 0.9, 0.45, '#9CEEFF');

  return b.build({
    id: 'vec-hard-aurora',
    title: 'Northern Lights Fjord',
    shortTitle: 'Aurora Fjord',
    subtitle: 'Shimmering aurora curtains, Lofoten snow peaks & glowing red rorbuer cabins',
    description: 'Extra-hard Master pure-vector Arctic night panorama with multi-ribbon Aurora Borealis curtains, faceted snow peaks, glowing waterfront fisherman cabins, drift ice, and frosted pines. Razor-sharp at 2000% zoom.',
    difficulty: 'Master',
  });
}

export const PURE_VECTOR_HARD_SCENES: PureVectorScene[] = [
  buildAlpineLakeMaster(),
  buildAmalfiSunsetMaster(),
  buildWaterfallMaster(),
  buildAuroraFjordMaster(),
];

import { LetterCode, PaletteDef, SceneCategory, SwatchDef } from '../types';
import { indexToLetter } from './palettes';
import { PURE_VECTOR_HARD_SCENES } from './vectorHardScenes';

export const VECTOR_W = 1200;
export const VECTOR_H = 750;

export interface VectorGradientDef {
  id: string;
  kind: 'linear' | 'radial';
  x1?: string;
  y1?: string;
  x2?: string;
  y2?: string;
  cx?: string;
  cy?: string;
  r?: string;
  stops: Array<{ offset: string; color: string; opacity?: number }>;
}

export interface VectorShape {
  id: number;
  letter: LetterCode;
  name: string;
  /** SVG path `d` attribute (all shapes normalized to path or primitives for exact border/label control) */
  d: string;
  /** Solid hex color OR url(#gradId) */
  fill: string;
  /** Solid hex fallback shown in swatch chip & dotted highlight */
  swatchHex: string;
  /** Optimal interior label center in SVG viewBox coordinates (0..1200, 0..750) */
  labelX: number;
  labelY: number;
  /** Approximate max readable font size (scaled down smoothly with zoom) */
  labelSize: number;
  /** Optional inner stroke weight multiplier for delicate details (default 1) */
  strokeScale?: number;
  /** When true, keep a subtle ink outline even after painting for illustrated crispness */
  keepInkWhenDone?: boolean;
  /** Optional SVG fill rule (evenodd used for traced shapes with interior cutouts/holes) */
  fillRule?: 'nonzero' | 'evenodd';
  /** Optional SVG transform attribute preserved from imported Illustrator/Figma/Canva SVGs */
  transform?: string;
}

export interface VectorDecorStroke {
  d: string;
  strokeWidth?: number;
  strokeColor?: string;
  opacity?: number;
  fill?: string;
  transform?: string;
}

export interface PureVectorScene {
  id: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  difficulty: 'Easy' | 'Medium' | 'Challenging' | 'Hard' | 'Master';
  gradients: VectorGradientDef[];
  shapes: VectorShape[];
  /** Crisp fine internal ink details rendered sharply in monochrome BEFORE painting & kept crisp over fills */
  decorations: VectorDecorStroke[];
  /** Optional native SVG viewBox dimensions (defaults to VECTOR_W x VECTOR_H) */
  width?: number;
  height?: number;
  /** Optional target gallery category chosen by the admin (defaults to 'vector') */
  category?: SceneCategory;
  /** Dedicated authored palette matched 100% to every region's exact swatch */
  palette: PaletteDef;
}

/* -------------------------------------------------------------------------- */
/* Compact geometry helpers (pure SVG paths — infinite resolution forever!)   */
/* -------------------------------------------------------------------------- */

function rectPath(x: number, y: number, w: number, h: number, rx = 0): string {
  if (rx <= 0) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
  const r = Math.min(rx, w / 2, h / 2);
  return `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
}

function circlePath(cx: number, cy: number, r: number): string {
  const c = +(r * 0.55228475).toFixed(2);
  return `M${cx - r} ${cy}C${cx - r} ${cy - c} ${cx - c} ${cy - r} ${cx} ${cy - r}C${cx + c} ${cy - r} ${cx + r} ${cy - c} ${cx + r} ${cy}C${cx + r} ${cy + c} ${cx + c} ${cy + r} ${cx} ${cy + r}C${cx - c} ${cy + r} ${cx - r} ${cy + c} ${cx - r} ${cy}Z`;
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  const kx = +(rx * 0.55228475).toFixed(2);
  const ky = +(ry * 0.55228475).toFixed(2);
  return `M${cx - rx} ${cy}C${cx - rx} ${cy - ky} ${cx - kx} ${cy - ry} ${cx} ${cy - ry}C${cx + kx} ${cy - ry} ${cx + rx} ${cy - ky} ${cx + rx} ${cy}C${cx + rx} ${cy + ky} ${cx + kx} ${cy + ry} ${cx} ${cy + ry}C${cx - kx} ${cy + ry} ${cx - rx} ${cy + ky} ${cx - rx} ${cy}Z`;
}

function starPath(cx: number, cy: number, outerR: number, innerR: number, pts = 5): string {
  const parts: string[] = [];
  for (let i = 0; i < pts * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / pts - Math.PI / 2;
    const x = +(cx + Math.cos(a) * r).toFixed(1);
    const y = +(cy + Math.sin(a) * r).toFixed(1);
    parts.push(`${i === 0 ? 'M' : 'L'}${x} ${y}`);
  }
  return `${parts.join('')}Z`;
}

function hexPath(cx: number, cy: number, r: number, rotDeg = 0): string {
  const parts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = ((i * 60 + rotDeg) * Math.PI) / 180;
    const x = +(cx + Math.cos(a) * r).toFixed(1);
    const y = +(cy + Math.sin(a) * r).toFixed(1);
    parts.push(`${i === 0 ? 'M' : 'L'}${x} ${y}`);
  }
  return `${parts.join('')}Z`;
}

function pineTreePath(cx: number, baseY: number, w: number, h: number): string {
  const hw = w / 2;
  return [
    `M${cx} ${baseY - h}`,
    `L${cx + hw * 0.56} ${baseY - h * 0.62}`,
    `L${cx + hw * 0.34} ${baseY - h * 0.64}`,
    `L${cx + hw * 0.8} ${baseY - h * 0.31}`,
    `L${cx + hw * 0.52} ${baseY - h * 0.33}`,
    `L${cx + hw} ${baseY}`,
    `L${cx - hw} ${baseY}`,
    `L${cx - hw * 0.52} ${baseY - h * 0.33}`,
    `L${cx - hw * 0.8} ${baseY - h * 0.31}`,
    `L${cx - hw * 0.34} ${baseY - h * 0.64}`,
    `L${cx - hw * 0.56} ${baseY - h * 0.62}`,
    'Z',
  ].join('');
}

function lumOf(hex: string): number {
  const c = hex.replace('#', '');
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

class SceneBuilder {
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
    if (!letter || !swatchHex || !baseFill) return;
    this.shapes.push({
      id: this.shapes.length,
      letter,
      name,
      d,
      fill: opts?.fill ?? baseFill,
      swatchHex,
      labelX,
      labelY,
      labelSize,
      strokeScale: opts?.strokeScale,
      keepInkWhenDone: opts?.keepInkWhenDone,
    });
  }

  decor(d: string, strokeWidth = 1.6, opacity = 0.9, strokeColor = '#181410', fill = 'none') {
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
        name: `${meta.shortTitle} Vector`,
        subtitle: `${this.swatches.length} crisp vector shades`,
        previewHexes,
        swatches: this.swatches,
      },
    };
  }
}

/* -------------------------------------------------------------------------- */
/* 1. Beacon Point Lighthouse (Pure Vector HD)                                */
/* -------------------------------------------------------------------------- */
function buildLighthouse(): PureVectorScene {
  const b = new SceneBuilder();
  b.grad({
    id: 'lh-sky',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#2F88E8' },
      { offset: '58%', color: '#6EC8FA' },
      { offset: '100%', color: '#B8EEFF' },
    ],
  });
  b.grad({
    id: 'lh-sun-halo',
    kind: 'radial',
    cx: '50%', cy: '50%', r: '50%',
    stops: [
      { offset: '0%', color: '#FFFCE6', opacity: 1 },
      { offset: '55%', color: '#FFEFA8', opacity: 0.9 },
      { offset: '100%', color: '#AEE8FF', opacity: 0.15 },
    ],
  });
  b.grad({
    id: 'lh-sea',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#0094C6' },
      { offset: '45%', color: '#00BDD6' },
      { offset: '100%', color: '#00E0C6' },
    ],
  });

  b.swatch('sky', 'Cerulean Sky', '#4AB0F5', 'url(#lh-sky)');
  b.swatch('halo', 'Sun Glow', '#FFF2B8', 'url(#lh-sun-halo)');
  b.swatch('sun', 'Warm Sun', '#FFFBE0');
  b.swatch('cloudW', 'Cloud White', '#F8FBFF');
  b.swatch('cloudS', 'Cloud Shade', '#CFE4FB');
  b.swatch('sea', 'Ocean Teal', '#00B6D1', 'url(#lh-sea)');
  b.swatch('seaL', 'Sunlit Wave', '#66F0E8');
  b.swatch('seaD', 'Deep Reef', '#007DA6');
  b.swatch('foam', 'Sea Foam', '#FFFFFF');
  b.swatch('sand', 'Warm Sand', '#FBE3A7');
  b.swatch('sandS', 'Trail Ochre', '#DFC183');
  b.swatch('grassL', 'Cliff Meadow', '#B8CF3A');
  b.swatch('grassM', 'Sage Grass', '#769F2C');
  b.swatch('grassD', 'Pine Bush', '#345E2B');
  b.swatch('rockL', 'Slate Rock', '#6C6B73');
  b.swatch('rockD', 'Cliff Shadow', '#373942');
  b.swatch('red', 'Beacon Red', '#D93B32');
  b.swatch('cream', 'Tower Cream', '#FAF0CE');
  b.swatch('roof', 'Iron Dome', '#23282E');
  b.swatch('glass', 'Lantern Glow', '#FFF6BD');
  b.swatch('wood', 'Door Timber', '#6B3820');

  // Sky & sun
  b.add('sky', 'Upper Sky', rectPath(0, 0, 1200, 325), 260, 72, 22);
  b.add('halo', 'Sun Halo', circlePath(665, 118, 92), 665, 58, 12);
  b.add('sun', 'Sun Disc', circlePath(665, 118, 42), 665, 118, 15);

  // Layered clouds left & right
  b.add('cloudW', 'Left High Cloud', 'M0 20C55 15 110 42 150 78C205 68 260 95 292 132C350 128 415 150 480 182C350 190 155 190 0 188Z', 175, 118, 15);
  b.add('cloudS', 'Left Cloud Shade', 'M0 154C108 138 228 152 340 176C405 162 465 170 508 190C360 204 170 208 0 212Z', 180, 184, 13);
  b.add('cloudW', 'Low Mist Left', 'M0 208C92 178 210 188 292 224C368 214 445 234 522 288L0 288Z', 110, 244, 14);
  b.add('cloudW', 'Right Cloud', 'M1200 100C1125 94 1068 122 1030 156C968 148 912 172 868 206C820 208 776 232 742 282L1200 282Z', 1075, 178, 14);
  b.add('cloudS', 'Right Cloud Shade', 'M1200 206C1098 192 984 202 888 232C828 242 780 264 742 286L1200 286Z', 1070, 250, 13);

  // Far headland + cottages
  b.add('grassM', 'Far Left Headland', 'M0 250C98 226 196 244 295 276C348 286 392 300 426 308L0 308Z', 120, 272, 12);
  b.add('grassL', 'Far Right Hill', 'M955 304C1025 268 1110 252 1200 248L1200 308Z', 1138, 280, 12);

  // Ocean layers & foam
  b.add('sea', 'Main Cove Water', 'M0 306L1200 306L1200 750L0 750Z', 420, 445, 22);
  b.add('seaD', 'Horizon Band', 'M0 306L1200 306L1200 330L0 330Z', 560, 318, 10);
  b.add('seaL', 'Sun Reflection 1', 'M520 338C600 332 695 332 765 342C690 354 590 356 520 338Z', 640, 344, 10);
  b.add('seaL', 'Sun Reflection 2', 'M492 368C585 358 708 358 790 374C705 390 580 392 492 368Z', 636, 374, 11);
  b.add('seaL', 'Sun Reflection 3', 'M518 408C605 398 692 400 760 416C685 430 595 428 518 408Z', 640, 414, 11);
  b.add('seaD', 'Wave Shadow Left', 'M108 380C188 354 290 350 385 362C280 378 190 400 108 380Z', 240, 368, 10);
  b.add('seaL', 'Shallow Arc', 'M116 420C148 392 204 378 268 378C198 418 172 478 228 532C302 588 450 588 552 552C440 606 276 616 176 558C112 522 88 468 116 420Z', 164, 492, 12);
  b.add('foam', 'Shoreline Foam', 'M172 524C214 576 312 608 424 602C504 598 574 572 628 538C582 590 498 626 396 628C284 630 184 596 142 544Z', 368, 608, 11);

  // Sailboat & reflection
  b.add('seaD', 'Boat Shadow', 'M412 414C446 404 494 404 522 416C488 430 444 430 412 414Z', 466, 416, 9);
  b.add('cream', 'Boat Hull', 'M424 398L498 396C494 410 478 418 446 418C430 418 424 410 424 398Z', 462, 408, 9);
  b.add('wood', 'Boat Trim', 'M426 398L498 396L495 404L428 406Z', 462, 402, 7);
  b.add('foam', 'Main Sail', 'M460 302L426 392L460 392Z', 446, 366, 9);
  b.add('cloudS', 'Jib Sail', 'M464 316L464 392L494 388Z', 476, 368, 9);

  // Beach & winding path
  b.add('sand', 'Main Beach', 'M0 448C94 452 146 502 184 554C244 612 372 630 492 612C572 600 638 564 686 558L740 750L0 750Z', 495, 678, 18);
  b.add('sandS', 'Coastal Trail', 'M0 578C106 566 154 622 206 672C258 720 330 742 396 750L292 750C224 736 168 696 122 652C82 614 48 602 0 604Z', 196, 686, 12);

  // Left mossy headland & rocks
  b.add('grassL', 'Left Slope', 'M0 328C96 328 164 366 196 412C120 424 48 418 0 404Z', 82, 376, 13);
  b.add('rockL', 'Left Outcrop', 'M0 392C72 388 134 404 166 446C106 462 46 468 0 468Z', 72, 434, 12);
  b.add('grassM', 'Left Lower Turf', 'M0 518C74 522 148 548 182 586C116 588 52 574 0 562Z', 74, 554, 11);
  b.add('grassL', 'Trail Verge', 'M0 602C72 602 144 646 196 694C236 728 282 746 312 750L0 750Z', 96, 696, 15);
  b.add('grassD', 'Foreground Bush L', 'M0 632C58 634 102 668 124 714C146 722 174 738 188 750L0 750Z', 58, 712, 13);

  // Right cliffs & grass plateau
  b.add('grassL', 'Lighthouse Plateau', 'M610 434C690 388 835 376 965 370C1060 366 1135 352 1200 340L1200 500L660 540Z', 815, 424, 16);
  b.add('rockD', 'Cliff Face Base', 'M542 544C578 504 612 464 636 426C704 424 760 442 828 450C882 440 946 456 978 492C890 542 740 582 542 544Z', 735, 502, 15);
  b.add('rockL', 'Cliff Sun Facet', 'M642 436L696 428L716 498L652 536Z', 682, 476, 11);
  b.add('rockL', 'Cliff Ridge 2', 'M764 452L828 446L846 520L762 558Z', 804, 496, 11);
  b.add('grassM', 'Right Mid Slope', 'M640 548C785 524 940 478 1060 442C1116 428 1164 432 1200 446L1200 622L560 750L440 750C492 678 576 592 640 548Z', 945, 560, 18);
  b.add('grassL', 'Right Bright Meadow', 'M580 750C696 672 824 618 964 590C1056 572 1138 566 1200 572L1200 750Z', 1020, 678, 18);
  b.add('grassD', 'Right Foreground Bush', 'M920 750C982 692 1062 664 1142 662C1168 662 1188 668 1200 676L1200 750Z', 1106, 718, 14);
  b.add('rockD', 'Stepping Stone Rock', 'M860 518C906 498 962 504 996 528C976 558 916 572 868 556Z', 928, 534, 12);
  b.add('rockL', 'Foreground Boulder', 'M576 664C626 632 696 634 736 668C708 706 628 720 576 696Z', 658, 672, 12);
  b.add('rockD', 'Sea Rock', 'M442 528C474 504 516 508 538 532C514 550 468 552 442 528Z', 490, 532, 10);

  // Small cottages on far headland
  b.add('cream', 'Left Cottage', rectPath(48, 250, 26, 20), 61, 261, 7);
  b.add('red', 'Left Roof', 'M44 252L61 236L78 252Z', 61, 246, 6);
  b.add('cream', 'Left Cottage 2', rectPath(142, 258, 24, 18), 154, 267, 7);
  b.add('red', 'Left Roof 2', 'M138 259L154 244L170 259Z', 154, 253, 6);
  b.add('cream', 'Right Cottage', rectPath(1062, 262, 24, 18), 1074, 271, 7);
  b.add('red', 'Right Roof', 'M1058 263L1074 248L1090 263Z', 1074, 257, 6);

  // Iconic Striped Lighthouse Tower
  b.add('cream', 'Keeper Shed Wall', rectPath(804, 344, 48, 48), 828, 368, 9);
  b.add('red', 'Keeper Shed Roof', 'M798 346L828 326L854 346Z', 828, 338, 8);
  b.add('red', 'Base Stripe', 'M842 364L960 364L964 400L838 400Z', 901, 382, 12);
  b.add('cream', 'Lower Cream Band', 'M850 302L952 302L960 364L842 364Z', 901, 333, 13);
  b.add('red', 'Mid Red Band', 'M858 242L944 242L952 302L850 302Z', 901, 272, 13);
  b.add('cream', 'Upper Cream Band', 'M866 184L936 184L944 242L858 242Z', 901, 213, 12);
  b.add('red', 'Gallery Base', 'M850 156L952 156L942 184L860 184Z', 901, 170, 11);
  b.add('glass', 'Lantern Room', rectPath(876, 102, 50, 34), 901, 119, 10);
  b.add('roof', 'Lantern Dome', 'M868 104C868 74 934 74 934 104Z', 901, 90, 10);
  b.add('wood', 'Tower Door', rectPath(892, 358, 22, 42, 4), 903, 379, 8);
  b.add('seaD', 'Tower Window 1', rectPath(894, 212, 14, 22, 3), 901, 223, 7);
  b.add('seaD', 'Tower Window 2', rectPath(894, 266, 14, 20, 3), 901, 276, 7);

  // Fine crisp decorative line details (visible in B&W BEFORE painting!)
  b.decor('M901 44L901 76', 2.6);
  b.decor(circlePath(901, 74, 4), 1.8, 1, '#181410', '#181410');
  b.decor('M848 136L954 136M848 156L954 156M856 136V156M874 136V156M892 136V156M910 136V156M928 136V156M946 136V156', 1.8);
  b.decor('M892 102V136M910 102V136M876 119H926', 1.4);
  b.decor('M460 288V396', 2.2);
  b.decor('M806 544L838 552M824 562L856 570M842 580L874 588M860 598L892 606M878 616L910 624', 1.9);

  return b.build({
    id: 'vec-lighthouse',
    title: 'Beacon Point Lighthouse',
    shortTitle: 'Beacon Point',
    subtitle: 'Infinite-zoom pure vector coastal cliffside with striped lighthouse & cove',
    description: 'Razor-sharp pure SVG coastal lighthouse with layered clouds, sun glow, cliffs, sailboat, and turquoise cove waves.',
    difficulty: 'Easy',
  });
}

/* -------------------------------------------------------------------------- */
/* 2. Moonlit Owl Sanctuary (Pure Vector HD)                                  */
/* -------------------------------------------------------------------------- */
function buildOwl(): PureVectorScene {
  const b = new SceneBuilder();
  b.grad({
    id: 'owl-sky',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#083440' },
      { offset: '60%', color: '#0E5560' },
      { offset: '100%', color: '#1B6F78' },
    ],
  });
  b.grad({
    id: 'owl-moon-glow',
    kind: 'radial',
    cx: '50%', cy: '50%', r: '50%',
    stops: [
      { offset: '0%', color: '#FFF7D6', opacity: 1 },
      { offset: '55%', color: '#FFD98E', opacity: 0.9 },
      { offset: '100%', color: '#0E5560', opacity: 0.1 },
    ],
  });

  b.swatch('night', 'Midnight Teal', '#0B434E', 'url(#owl-sky)');
  b.swatch('glow', 'Moon Aura', '#F7CB7C', 'url(#owl-moon-glow)');
  b.swatch('moon', 'Full Moon', '#FFF4CE');
  b.swatch('crater', 'Moon Cream', '#F5DFAA');
  b.swatch('star', 'Starlight Gold', '#FFEFA8');
  b.swatch('hillF', 'Distant Ridge', '#2E595C');
  b.swatch('hillM', 'Mid Pine Hill', '#3E6E46');
  b.swatch('hillN', 'Near Forest', '#2D5937');
  b.swatch('pine', 'Evergreen', '#1B3E2B');
  b.swatch('bark', 'Oak Bark', '#6D4C2D');
  b.swatch('barkD', 'Bark Shade', '#442C19');
  b.swatch('moss', 'Branch Moss', '#8AB045');
  b.swatch('leaf', 'Oak Leaf', '#6C9438');
  b.swatch('owlD', 'Chestnut Wing', '#9B4F28');
  b.swatch('owlM', 'Amber Plumage', '#C97B43');
  b.swatch('owlL', 'Warm Belly', '#F2CFA0');
  b.swatch('owlFace', 'Face Disc', '#FCE7C4');
  b.swatch('beak', 'Golden Beak', '#F4B036');
  b.swatch('eye', 'Obsidian Eye', '#1A1614');

  // Night sky & glowing moon
  b.add('night', 'Night Sky', rectPath(0, 0, 1200, 750), 180, 140, 24);
  b.add('glow', 'Moon Glow', circlePath(600, 232, 232), 600, 72, 16);
  b.add('moon', 'Full Moon', circlePath(600, 232, 162), 600, 114, 18);
  b.add('crater', 'Moon Crater L', circlePath(512, 198, 34), 512, 198, 10);
  b.add('crater', 'Moon Crater R', circlePath(688, 256, 44), 688, 256, 11);
  b.add('crater', 'Moon Crater Top', ellipsePath(632, 142, 28, 18), 632, 142, 9);

  // Twinkling stars
  const stars: Array<[number, number, number]> = [
    [130, 92, 14], [250, 148, 10], [348, 76, 12], [900, 96, 14], [1048, 142, 11],
    [1112, 236, 9], [168, 224, 9], [964, 244, 10], [218, 326, 8], [1082, 324, 8],
  ];
  stars.forEach(([sx, sy, sr], idx) => {
    b.add('star', `Star ${idx + 1}`, starPath(sx, sy, sr, sr * 0.44, 5), sx, sy, Math.max(6, sr * 0.65));
  });

  // Layered misty hills & pine trees
  b.add('hillF', 'Far Hill', 'M0 578C260 540 420 558 600 576C780 540 940 532 1200 556L1200 750L0 750Z', 610, 610, 15);
  b.add('hillM', 'Left Pine Ridge', 'M0 542C190 542 355 604 545 750L0 750Z', 240, 646, 16);
  b.add('hillN', 'Right Pine Ridge', 'M618 750C810 604 1005 538 1200 528L1200 750Z', 960, 648, 16);

  const pines: Array<[number, number, number, number]> = [
    [94, 750, 112, 260], [220, 750, 86, 196], [330, 750, 74, 162],
    [926, 750, 78, 174], [1044, 750, 102, 228], [1148, 750, 116, 274],
  ];
  pines.forEach(([px, py, pw, ph], idx) => {
    b.add('pine', `Pine ${idx + 1}`, pineTreePath(px, py, pw, ph), px, py - ph * 0.32, 11);
  });

  // Sweeping gnarled oak branch
  b.add('bark', 'Main Branch', 'M0 448C145 456 268 418 424 446C558 470 704 456 842 384C958 324 1076 286 1200 282L1200 352C1074 352 968 392 848 456C704 528 538 534 388 504C250 476 132 508 0 512Z', 300, 466, 13);
  b.add('barkD', 'Branch Underside', 'M0 494C132 490 250 462 392 486C542 514 704 508 848 436C968 372 1074 334 1200 332L1200 356C1074 358 968 396 848 460C704 532 538 538 388 508C250 480 132 512 0 516Z', 748, 490, 10);
  b.add('moss', 'Moss Patch Left', 'M184 432C222 406 276 408 314 434C276 446 224 446 184 432Z', 248, 428, 10);
  b.add('moss', 'Moss Patch Right', 'M828 388C872 340 946 312 1024 304C1004 338 946 376 828 388Z', 930, 344, 11);
  b.add('leaf', 'Oak Leaf L1', 'M140 426C116 382 146 346 176 352C194 382 178 416 140 426Z', 156, 388, 9);
  b.add('leaf', 'Oak Leaf R1', 'M1052 292C1056 244 1094 218 1122 232C1124 264 1094 294 1052 292Z', 1086, 260, 9);
  b.add('leaf', 'Oak Leaf R2', 'M776 410C752 368 776 334 804 342C822 368 806 398 776 410Z', 788, 376, 8);

  // Adorable owl silhouette — layered wings, heart belly, facial disc, glossy eyes
  b.add('owlM', 'Tail Feathers', 'M528 486L556 566L586 558L604 494Z', 562, 526, 9);
  b.add('owlD', 'Tail Tip', 'M550 538L556 566L586 558L582 532Z', 568, 548, 7);
  b.add('owlL', 'Owl Body', 'M526 322C522 252 558 214 606 214C656 214 692 254 686 326C682 406 664 468 606 476C546 468 528 404 526 322Z', 610, 382, 16);
  b.add('owlM', 'Crown Hood', 'M532 288C528 232 558 202 606 202C654 202 686 232 680 288C662 246 638 234 606 234C574 234 550 246 532 288Z', 606, 222, 11);
  b.add('owlD', 'Left Wing Base', 'M528 326C486 364 480 426 516 466C554 452 574 406 568 348C554 334 542 326 528 326Z', 524, 396, 12);
  b.add('owlM', 'Left Wing Scallop', 'M518 352C498 378 494 416 516 446C542 434 554 398 548 362Z', 522, 400, 9);
  b.add('owlFace', 'Left Face Disc', circlePath(580, 294, 42), 580, 294, 10);
  b.add('owlFace', 'Right Face Disc', circlePath(634, 294, 42), 634, 294, 10);
  b.add('eye', 'Left Eye', circlePath(582, 290, 14), 582, 290, 8, { keepInkWhenDone: true });
  b.add('eye', 'Right Eye', circlePath(632, 290, 14), 632, 290, 8, { keepInkWhenDone: true });
  b.add('beak', 'Beak', 'M606 292L618 310L606 324L594 310Z', 606, 308, 8);
  b.add('beak', 'Left Talon', 'M562 464C554 478 558 490 570 490C582 490 584 478 576 464Z', 570, 478, 7);
  b.add('beak', 'Right Talon', 'M628 464C620 478 624 490 636 490C648 490 650 478 642 464Z', 636, 478, 7);

  // Crisp glossy eye catchlights & belly plume ticks
  b.decor(circlePath(577, 285, 4.2), 0.5, 1, '#FFFFFF', '#FFFFFF');
  b.decor(circlePath(627, 285, 4.2), 0.5, 1, '#FFFFFF', '#FFFFFF');
  b.decor('M592 362C598 370 606 362 612 362M574 392C580 400 588 392 594 392M622 392C628 400 636 392 642 392M588 424C594 432 602 424 608 424M616 424C622 432 630 424 636 424', 1.8, 0.72, '#8F4D2A');

  return b.build({
    id: 'vec-owl',
    title: 'Moonlit Owl Sanctuary',
    shortTitle: 'Moonlit Owl',
    subtitle: 'Glowing full moon, starry teal sky, mossy oak & expressive vector owl',
    description: 'Hand-crafted midnight vector owl scene with luminous moon aura, pine hills, mossy branch, and glossy vector eyes.',
    difficulty: 'Easy',
  });
}

/* -------------------------------------------------------------------------- */
/* 3. Emerald Greenhouse Dome (Pure Vector HD)                                */
/* -------------------------------------------------------------------------- */
function buildGreenhouse(): PureVectorScene {
  const b = new SceneBuilder();
  b.grad({
    id: 'gh-sky',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#8ED8F8' },
      { offset: '100%', color: '#E4F7FF' },
    ],
  });
  b.grad({
    id: 'gh-dome',
    kind: 'radial',
    cx: '45%', cy: '35%', r: '70%',
    stops: [
      { offset: '0%', color: '#B4FAF5' },
      { offset: '60%', color: '#3EC4C6' },
      { offset: '100%', color: '#147C88' },
    ],
  });

  b.swatch('sky', 'Morning Sky', '#B7E7FC', 'url(#gh-sky)');
  b.swatch('cloud', 'Soft Cloud', '#FFFFFF');
  b.swatch('dome', 'Glass Teal', '#3EC4C6', 'url(#gh-dome)');
  b.swatch('cobalt', 'Stained Cobalt', '#2B78C5');
  b.swatch('aqua', 'Glass Aqua', '#7DF2E6');
  b.swatch('iron', 'Iron Frame', '#0D5E63');
  b.swatch('stone', 'Marble Stone', '#F0EAE0');
  b.swatch('stoneS', 'Stone Shade', '#CEC4B5');
  b.swatch('wisteria', 'Wisteria Lilac', '#A988E6');
  b.swatch('iris', 'Royal Iris', '#6C56C9');
  b.swatch('leafL', 'Fern Green', '#68B458');
  b.swatch('leafD', 'Deep Hedge', '#2F6E3C');
  b.swatch('water', 'Fountain Pool', '#38D4EC');
  b.swatch('waterL', 'Water Sparkle', '#B8FAFF');

  // Sky & clouds
  b.add('sky', 'Sky Backdrop', rectPath(0, 0, 1200, 460), 960, 110, 20);
  b.add('cloud', 'Cloud Ribbon', 'M760 88C812 58 880 62 924 96C968 88 1020 104 1054 134L720 134Z', 900, 108, 12);

  // Courtyard stone floor
  b.add('stone', 'Courtyard Floor', rectPath(0, 442, 1200, 308), 160, 620, 18);
  b.add('stoneS', 'Courtyard Shadow Band', 'M0 442H1200V492H0Z', 840, 466, 12);

  // Main Victorian glass dome & wing conservatory
  b.add('dome', 'Grand Center Dome', 'M228 242C228 84 552 84 552 242Z', 390, 152, 18);
  b.add('dome', 'Right Cupola Dome', 'M540 286C540 162 778 162 778 286Z', 658, 212, 15);
  b.add('iron', 'Cupola Spire', 'M654 134L664 134L666 168L652 168Z', 659, 151, 7);
  b.add('iron', 'Main Dome Cornice', rectPath(214, 240, 352, 24, 4), 390, 252, 10);
  b.add('iron', 'Conservatory Facade Frame', rectPath(146, 264, 434, 232), 182, 300, 12);

  // Stained glass panes matrix across facade
  for (let col = 0; col < 6; col++) {
    const px = 172 + col * 62;
    const isArch = col === 2 || col === 3;
    const key = (col % 3 === 0) ? 'cobalt' : (col % 2 === 0 ? 'aqua' : 'dome');
    b.add(
      key,
      `Glass Pane Top ${col + 1}`,
      rectPath(px, 286, 48, isArch ? 94 : 88, 12),
      px + 24,
      332,
      9
    );
    b.add(
      col % 2 === 0 ? 'aqua' : 'cobalt',
      `Glass Pane Low ${col + 1}`,
      rectPath(px, 392, 48, 86, 6),
      px + 24,
      435,
      9
    );
  }

  // Right classical arcade & columns
  b.add('stone', 'Arcade Beam', rectPath(780, 264, 420, 34), 980, 281, 11);
  for (let i = 0; i < 4; i++) {
    const cx = 810 + i * 102;
    b.add('stoneS', `Column Shaft ${i + 1}`, rectPath(cx, 298, 28, 184), cx + 14, 390, 9);
    b.add('stone', `Column Cap ${i + 1}`, rectPath(cx - 8, 294, 44, 18, 3), cx + 14, 303, 7);
    b.add('sky', `Arcade Arch ${i + 1}`, `M${cx + 28} 442V358C${cx + 28} 312 ${cx + 102} 312 ${cx + 102} 358V442Z`, cx + 65, 384, 10);
  }

  // Hanging wisteria clusters
  const wisterias: Array<[number, number, number]> = [
    [820, 296, 36], [896, 304, 44], [998, 292, 40], [1096, 300, 48], [1166, 290, 36],
  ];
  wisterias.forEach(([wx, wy, wr], idx) => {
    b.add('wisteria', `Wisteria ${idx + 1}`, ellipsePath(wx, wy + wr * 0.55, wr * 0.58, wr), wx, wy + wr * 0.55, 9);
  });

  // Star-shaped mosaic fountain in foreground
  b.add('cobalt', 'Fountain Outer Star', 'M498 548L624 514L750 548L848 594L750 644L624 684L498 644L400 594Z', 624, 666, 12);
  b.add('water', 'Fountain Pool', 'M518 556L624 526L730 556L812 594L730 634L624 666L518 634L436 594Z', 538, 608, 12);
  b.add('waterL', 'Pool Ripple', ellipsePath(624, 594, 110, 34), 624, 616, 10);
  b.add('stone', 'Fountain Pedestal', rectPath(608, 520, 32, 74, 6), 624, 560, 8);
  b.add('stoneS', 'Fountain Basin', ellipsePath(624, 524, 56, 18), 624, 524, 9);
  b.add('waterL', 'Fountain Spray', 'M624 446C600 478 584 504 584 522L664 522C664 504 648 478 624 446Z', 624, 492, 9);

  // Foreground botanical hedges & irises
  b.add('leafD', 'Left Garden Hedge', 'M0 490C110 476 226 520 264 606L302 750L0 750Z', 92, 650, 15);
  b.add('leafL', 'Left Fern Spray', 'M0 572C94 532 178 556 224 640C142 648 64 654 0 656Z', 98, 604, 12);
  b.add('iris', 'Iris Bloom 1', circlePath(106, 564, 24), 106, 564, 9);
  b.add('iris', 'Iris Bloom 2', circlePath(168, 606, 20), 168, 606, 8);
  b.add('iris', 'Iris Bloom 3', circlePath(74, 646, 22), 74, 646, 8);
  b.add('leafL', 'Right Fern Corner', 'M1200 574C1108 558 1032 612 992 750L1200 750Z', 1126, 682, 14);
  b.add('iris', 'Right Iris', circlePath(1118, 622, 24), 1118, 622, 9);

  // Crisp architectural dome ribs
  b.decor('M390 120V240M314 134Q322 186 296 240M466 134Q458 186 484 240M234 198H546M262 158H518', 1.7);
  b.decor('M658 168V286M602 192Q608 238 592 286M714 192Q708 238 724 286M552 246H766', 1.5);

  return b.build({
    id: 'vec-greenhouse',
    title: 'Emerald Greenhouse Dome',
    shortTitle: 'Greenhouse Dome',
    subtitle: 'Symmetrical stained-glass Victorian dome, classical arcade & mosaic fountain',
    description: 'Ultra-crisp architectural vector conservatory with glass dome ribs, wisteria drapes, irises, and sparkling star fountain.',
    difficulty: 'Medium',
  });
}

/* -------------------------------------------------------------------------- */
/* 4. Kyoto Sunset Pagoda (Pure Vector HD)                                    */
/* -------------------------------------------------------------------------- */
function buildPagoda(): PureVectorScene {
  const b = new SceneBuilder();
  b.grad({
    id: 'kp-sky',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#39457F' },
      { offset: '42%', color: '#D96B70' },
      { offset: '100%', color: '#FFC578' },
    ],
  });
  b.grad({
    id: 'kp-pond',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#F59B75' },
      { offset: '55%', color: '#5D6FA2' },
      { offset: '100%', color: '#27355E' },
    ],
  });

  b.swatch('sky', 'Sunset Sky', '#E07C72', 'url(#kp-sky)');
  b.swatch('sun', 'Twilight Sun', '#FFF1C4');
  b.swatch('fuji', 'Mount Fuji', '#5D6998');
  b.swatch('snow', 'Snow Cap', '#FFF4F4');
  b.swatch('hill', 'Cedar Hill', '#2D484B');
  b.swatch('pond', 'Lotus Pond', '#6672A4', 'url(#kp-pond)');
  b.swatch('ripple', 'Gold Ripple', '#FFE29E');
  b.swatch('crimson', 'Pagoda Vermilion', '#D83B32');
  b.swatch('slate', 'Eave Slate', '#283242');
  b.swatch('cream', 'Shoji Paper', '#FCEFD4');
  b.swatch('sakura', 'Sakura Blush', '#FFAAC4');
  b.swatch('sakuraD', 'Sakura Rose', '#E5749B');
  b.swatch('bark', 'Cherry Trunk', '#4E3028');
  b.swatch('stone', 'Lantern Stone', '#B2ADA4');

  b.add('sky', 'Sunset Sky', rectPath(0, 0, 1200, 490), 520, 120, 22);
  b.add('sun', 'Setting Sun', circlePath(420, 326, 98), 420, 300, 16);
  b.add('fuji', 'Mount Fuji', 'M120 488C248 418 338 332 394 252L488 252C542 332 632 418 764 488Z', 442, 404, 16);
  b.add('snow', 'Fuji Snow Cap', 'M356 306C372 284 384 268 394 252L488 252C498 268 510 284 526 306L492 328L462 308L438 332L404 308Z', 441, 286, 11);
  b.add('hill', 'Far Shore Hill', 'M0 448C220 416 420 452 640 468C840 434 1020 420 1200 442L1200 508L0 508Z', 160, 466, 13);

  // Mirror pond & gold ripples
  b.add('pond', 'Main Lotus Pond', rectPath(0, 492, 1200, 258), 240, 620, 20);
  b.add('ripple', 'Sun Shimmer 1', ellipsePath(420, 540, 88, 12), 420, 540, 9);
  b.add('ripple', 'Sun Shimmer 2', ellipsePath(420, 586, 124, 15), 420, 586, 10);
  b.add('ripple', 'Sun Shimmer 3', ellipsePath(420, 646, 158, 18), 420, 646, 11);

  // 5-tier Kyoto Pagoda
  for (let tier = 0; tier < 5; tier++) {
    const w = 176 - tier * 20;
    const y = 414 - tier * 58;
    const x = 860 - w / 2;
    b.add('cream', `Pagoda Wall ${tier + 1}`, rectPath(x + 18, y, w - 36, 42), 860, y + 21, 9);
    b.add(
      'slate',
      `Pagoda Roof ${tier + 1}`,
      `M${x - 28} ${y + 8}Q${x + 12} ${y - 6} ${x + 36} ${y - 24}H${x + w - 36}Q${x + w - 12} ${y - 6} ${x + w + 28} ${y + 8}Z`,
      860,
      y - 6,
      9
    );
    b.add('crimson', `Pagoda Rail ${tier + 1}`, rectPath(x + 12, y + 32, w - 24, 12), 860, y + 38, 7);
  }
  b.add('crimson', 'Pagoda Base', rectPath(752, 456, 216, 46), 860, 479, 12);
  b.decor('M860 56V154M846 82H874M842 104H878M838 126H882', 3.0);

  // Arched vermilion bridge
  b.add('crimson', 'Bridge Arch', 'M242 544C346 468 514 468 622 544L622 576C514 508 346 508 242 576Z', 432, 514, 12);
  b.add('stone', 'Stone Lantern', rectPath(660, 462, 34, 48, 4), 677, 486, 8);

  // Blooming sakura canopy left & right
  b.add('bark', 'Sakura Trunk L', 'M0 246C96 264 166 226 224 148L244 176C174 268 104 316 0 308Z', 96, 276, 10);
  b.add('sakuraD', 'Sakura Cloud Back L', circlePath(122, 134, 128), 96, 118, 15);
  b.add('sakura', 'Sakura Cloud Front L', circlePath(252, 104, 104), 252, 96, 14);
  b.add('sakura', 'Sakura Cloud Low L', circlePath(64, 218, 86), 54, 214, 12);
  b.add('sakuraD', 'Sakura Cloud Back R', circlePath(1124, 168, 126), 1124, 154, 15);
  b.add('sakura', 'Sakura Cloud Front R', circlePath(1038, 110, 88), 1038, 104, 13);

  return b.build({
    id: 'vec-pagoda',
    title: 'Kyoto Sunset Pagoda',
    shortTitle: 'Kyoto Pagoda',
    subtitle: 'Twilight Mount Fuji, 5-tier crimson pagoda, arched bridge & sakura clouds',
    description: 'Clean graphic vector Japanese twilight scene with snow-capped mountain, layered pagoda roofs, glowing lotus pond, and cherry blossoms.',
    difficulty: 'Medium',
  });
}

/* -------------------------------------------------------------------------- */
/* 5. Coral Reef Sea Turtle (Pure Vector HD)                                  */
/* -------------------------------------------------------------------------- */
function buildCoral(): PureVectorScene {
  const b = new SceneBuilder();
  b.grad({
    id: 'cr-water',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#27D7EC' },
      { offset: '42%', color: '#0A8EC8' },
      { offset: '100%', color: '#093770' },
    ],
  });

  b.swatch('water', 'Ocean Depth', '#0A8EC8', 'url(#cr-water)');
  b.swatch('ray', 'Sunbeam Aqua', '#9BFBFF');
  b.swatch('sand', 'Seafloor Sand', '#F4D89C');
  b.swatch('shellD', 'Emerald Scute', '#1C6E52');
  b.swatch('shellM', 'Lagoon Green', '#36A36D');
  b.swatch('skin', 'Turtle Sage', '#68C482');
  b.swatch('coralP', 'Coral Pink', '#FF6C85');
  b.swatch('coralO', 'Tangerine Coral', '#FF9444');
  b.swatch('kelp', 'Kelp Ribbon', '#288C55');
  b.swatch('fish', 'Clownfish Gold', '#FFC233');
  b.swatch('bubble', 'Pearl Bubble', '#E8FCFF');
  b.swatch('eye', 'Sea Eye', '#141B24');

  b.add('water', 'Ocean Backdrop', rectPath(0, 0, 1200, 620), 960, 120, 24);
  b.add('ray', 'Sunbeam 1', 'M220 0H340L520 560H360Z', 350, 130, 13);
  b.add('ray', 'Sunbeam 2', 'M560 0H660L790 560H640Z', 630, 120, 13);
  b.add('sand', 'Seafloor Sand', 'M0 612C240 572 480 638 740 598C940 568 1090 584 1200 606L1200 750L0 750Z', 610, 690, 20);

  // Branching kelp & coral reefs
  b.add('kelp', 'Kelp Left 1', 'M92 676C48 588 124 510 86 410C132 484 104 590 132 676Z', 96, 520, 10);
  b.add('kelp', 'Kelp Right 1', 'M1098 672C1154 576 1072 488 1118 394C1062 478 1094 580 1058 672Z', 1092, 520, 10);
  b.add('coralP', 'Pink Coral L', 'M148 648C136 588 112 560 124 524C144 540 162 568 176 588C188 548 212 522 232 524C238 566 218 608 216 648Z', 176, 594, 11);
  b.add('coralO', 'Orange Brain Coral', 'M868 628C868 556 978 556 978 628Z', 923, 596, 12);
  b.add('coralP', 'Pink Coral R', 'M992 640C1004 576 984 532 1018 504C1046 534 1034 590 1058 640Z', 1020, 580, 10);

  // Graceful vector sea turtle with geometric hexagonal scutes
  b.add('skin', 'Rear Flipper L', ellipsePath(440, 412, 56, 26), 440, 412, 9);
  b.add('skin', 'Rear Flipper R', ellipsePath(632, 434, 52, 24), 632, 434, 9);
  b.add('skin', 'Front Flipper Top', 'M588 264C642 184 748 168 796 196C752 246 680 292 624 316Z', 704, 224, 12);
  b.add('skin', 'Front Flipper Bottom', 'M642 356C722 396 762 468 738 518C684 484 622 434 584 394Z', 694, 444, 12);
  b.add('skin', 'Turtle Head', 'M712 276C778 260 834 294 824 342C808 378 746 378 704 346Z', 768, 324, 11);
  b.add('eye', 'Turtle Eye', circlePath(788, 312, 9), 788, 312, 6, { keepInkWhenDone: true });
  b.add('shellM', 'Carapace Dome', ellipsePath(572, 344, 166, 118), 478, 340, 14);
  b.add('shellD', 'Center Scute 1', hexPath(572, 344, 46, 0), 572, 344, 12);
  b.add('shellD', 'Top Scute', hexPath(572, 274, 34, 0), 572, 274, 10);
  b.add('shellD', 'Bottom Scute', hexPath(572, 414, 34, 0), 572, 414, 10);
  b.add('shellD', 'Front Scute', hexPath(646, 344, 34, 0), 646, 344, 10);

  // Darting clownfish & bubble trails
  b.add('fish', 'Clownfish 1', 'M286 244C320 220 356 234 368 244C356 254 320 268 286 244ZM286 244L262 224V264Z', 324, 244, 9);
  b.add('fish', 'Clownfish 2', 'M956 322C990 298 1026 312 1038 322C1026 332 990 346 956 322ZM956 322L932 302V342Z', 994, 322, 9);
  b.add('bubble', 'Bubble 1', circlePath(862, 250, 18), 862, 250, 8);
  b.add('bubble', 'Bubble 2', circlePath(896, 198, 24), 896, 198, 9);
  b.add('bubble', 'Bubble 3', circlePath(866, 140, 14), 866, 140, 7);
  b.add('bubble', 'Bubble 4', circlePath(214, 368, 20), 214, 368, 8);

  b.decor(circlePath(785, 309, 3), 0.5, 1, '#FFFFFF', '#FFFFFF');
  b.decor('M334 228V260M314 232V256', 3.4, 0.9, '#FFFFFF');
  b.decor('M1004 306V338M984 310V334', 3.4, 0.9, '#FFFFFF');

  return b.build({
    id: 'vec-coral',
    title: 'Coral Reef Sea Turtle',
    shortTitle: 'Coral Turtle',
    subtitle: 'Sunbeams piercing ocean depths, hexagonal shell turtle & coral garden',
    description: 'Clean geometric underwater vector illustration with sunlit rays, hexagonal turtle carapace, coral branches, kelp, and clownfish.',
    difficulty: 'Easy',
  });
}

/* -------------------------------------------------------------------------- */
/* 6. Starlight Balloon Valley (Pure Vector HD)                               */
/* -------------------------------------------------------------------------- */
function buildBalloons(): PureVectorScene {
  const b = new SceneBuilder();
  b.grad({
    id: 'bl-sky',
    kind: 'linear',
    x1: '0%', y1: '0%', x2: '0%', y2: '100%',
    stops: [
      { offset: '0%', color: '#1F2A5E' },
      { offset: '55%', color: '#6E4C8A' },
      { offset: '100%', color: '#F79D78' },
    ],
  });

  b.swatch('sky', 'Twilight Sky', '#5F4C86', 'url(#bl-sky)');
  b.swatch('moon', 'Crescent Gold', '#FFF2BF');
  b.swatch('mtnF', 'Misty Peak', '#4D5B8E');
  b.swatch('mtnM', 'Valley Ridge', '#31446C');
  b.swatch('mtnN', 'Foreground Slope', '#1E3446');
  b.swatch('river', 'Mirror River', '#78C2E6');
  b.swatch('red', 'Ruby Gore', '#E0444C');
  b.swatch('gold', 'Sunburst Gore', '#FFBC3B');
  b.swatch('teal', 'Aqua Gore', '#28B8B0');
  b.swatch('cream', 'Ivory Gore', '#FFF4DC');
  b.swatch('basket', 'Wicker Basket', '#8F5A30');

  b.add('sky', 'Evening Sky', rectPath(0, 0, 1200, 560), 140, 100, 22);
  b.add('moon', 'Crescent Moon', 'M1026 64C984 72 958 112 968 154C978 196 1018 220 1060 208C1018 206 988 176 988 138C988 100 1004 78 1026 64Z', 990, 134, 11);
  b.add('moon', 'Star 1', starPath(172, 116, 14, 6, 4), 172, 116, 7);
  b.add('moon', 'Star 2', starPath(814, 92, 12, 5, 4), 814, 92, 7);
  b.add('moon', 'Star 3', starPath(490, 82, 10, 4.5, 4), 490, 82, 6);

  // Layered canyon peaks & river
  b.add('mtnF', 'Far Peaks', 'M0 448L180 342L360 434L590 318L840 436L1040 348L1200 418L1200 560L0 560Z', 590, 412, 15);
  b.add('mtnM', 'Mid Valley', 'M0 510C220 430 390 486 580 546C760 488 940 426 1200 486L1200 750L0 750Z', 240, 540, 15);
  b.add('river', 'Winding River', 'M528 548C480 604 654 646 568 750H422C510 662 396 604 494 548Z', 514, 672, 12);
  b.add('mtnN', 'Foreground Bank L', 'M0 578C190 564 338 626 420 750L0 750Z', 160, 682, 15);
  b.add('mtnN', 'Foreground Bank R', 'M1200 566C980 560 760 632 612 750L1200 750Z', 990, 682, 15);

  // Reusable ornate vector hot-air balloon builder
  const addBalloon = (cx: number, cy: number, r: number, c1: string, c2: string, c3: string, idx: number) => {
    b.add(
      c1,
      `Balloon ${idx} Shell`,
      `M${cx} ${cy - r}C${cx + r * 1.18} ${cy - r} ${cx + r * 1.14} ${cy + r * 0.4} ${cx + r * 0.28} ${cy + r * 1.06}H${cx - r * 0.28}C${cx - r * 1.14} ${cy + r * 0.4} ${cx - r * 1.18} ${cy - r} ${cx} ${cy - r}Z`,
      cx - r * 0.56,
      cy - r * 0.1,
      Math.max(8, r * 0.14)
    );
    b.add(
      c2,
      `Balloon ${idx} Center Band`,
      `M${cx} ${cy - r}C${cx + r * 0.56} ${cy - r} ${cx + r * 0.56} ${cy + r * 0.44} ${cx + r * 0.16} ${cy + r * 1.06}H${cx - r * 0.16}C${cx - r * 0.56} ${cy + r * 0.44} ${cx - r * 0.56} ${cy - r} ${cx} ${cy - r}Z`,
      cx,
      cy - r * 0.18,
      Math.max(8, r * 0.15)
    );
    b.add(
      c3,
      `Balloon ${idx} Equator Stripe`,
      `M${cx - r * 0.94} ${cy + r * 0.04}Q${cx} ${cy + r * 0.34} ${cx + r * 0.94} ${cy + r * 0.04}L${cx + r * 0.86} ${cy + r * 0.26}Q${cx} ${cy + r * 0.56} ${cx - r * 0.86} ${cy + r * 0.26}Z`,
      cx,
      cy + r * 0.24,
      Math.max(7, r * 0.12)
    );
    b.add(
      'basket',
      `Balloon ${idx} Basket`,
      rectPath(cx - r * 0.22, cy + r * 1.24, r * 0.44, r * 0.3, 4),
      cx,
      cy + r * 1.39,
      Math.max(6, r * 0.1)
    );
    b.decor(`M${cx - r * 0.2} ${cy + r * 1.06}L${cx - r * 0.18} ${cy + r * 1.24}M${cx + r * 0.2} ${cy + r * 1.06}L${cx + r * 0.18} ${cy + r * 1.24}`, 1.5);
  };

  addBalloon(600, 214, 108, 'red', 'cream', 'gold', 1);
  addBalloon(296, 260, 74, 'teal', 'cream', 'red', 2);
  addBalloon(904, 294, 68, 'gold', 'red', 'cream', 3);
  addBalloon(444, 344, 42, 'cream', 'teal', 'gold', 4);
  addBalloon(774, 384, 36, 'teal', 'gold', 'cream', 5);

  return b.build({
    id: 'vec-balloons',
    title: 'Starlight Balloon Valley',
    shortTitle: 'Balloon Valley',
    subtitle: 'Twilight canyon, crescent moon & 5 ornate patterned hot-air balloons',
    description: 'Vibrant pure vector festival sky with layered mountains, mirror river, crescent moon, and striped hot-air balloons.',
    difficulty: 'Easy',
  });
}

export const PURE_VECTOR_SCENES: PureVectorScene[] = [
  ...PURE_VECTOR_HARD_SCENES,
  buildLighthouse(),
  buildOwl(),
  buildGreenhouse(),
  buildPagoda(),
  buildCoral(),
  buildBalloons(),
];

export const PURE_VECTOR_BY_ID = new Map<string, PureVectorScene>(
  PURE_VECTOR_SCENES.map((s) => [s.id, s])
);

let customVectorScenes: PureVectorScene[] = [];
const customVectorById = new Map<string, PureVectorScene>();

export function registerCustomVectorScenes(list: PureVectorScene[]): void {
  customVectorScenes = list;
  customVectorById.clear();
  for (const s of list) customVectorById.set(s.id, s);
}

export function getCustomVectorScenes(): PureVectorScene[] {
  return customVectorScenes;
}

export function getPureVectorScene(id?: string): PureVectorScene | undefined {
  if (!id) return undefined;
  return customVectorById.get(id) ?? PURE_VECTOR_BY_ID.get(id);
}

/**
 * Serialize any PureVectorScene cleanly into a standalone SVG string for
 * lossless 4K (3840x2160) / 8K (7680x4320) PNG raster export.
 */
export function renderVectorSceneToSvgString(
  scene: PureVectorScene,
  completedSet: Set<number>,
  showAllComplete: boolean
): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const gradXml = scene.gradients
    .map((g) => {
      const stops = g.stops
        .map(
          (st) =>
            `<stop offset="${st.offset}" stop-color="${st.color}"${st.opacity !== undefined ? ` stop-opacity="${st.opacity}"` : ''}/>`
        )
        .join('');
      if (g.kind === 'radial') {
        return `<radialGradient id="${g.id}" cx="${g.cx ?? '50%'}" cy="${g.cy ?? '50%'}" r="${g.r ?? '50%'}">${stops}</radialGradient>`;
      }
      return `<linearGradient id="${g.id}" x1="${g.x1 ?? '0%'}" y1="${g.y1 ?? '0%'}" x2="${g.x2 ?? '0%'}" y2="${g.y2 ?? '100%'}">${stops}</linearGradient>`;
    })
    .join('');

  const vw = scene.width ?? VECTOR_W;
  const vh = scene.height ?? VECTOR_H;

  const shapesXml = scene.shapes
    .map((sh) => {
      const painted = showAllComplete || completedSet.has(sh.id);
      const fill = painted ? sh.fill : '#FAF6EE';
      const stroke = painted
        ? sh.keepInkWhenDone
          ? '#181410'
          : showAllComplete
            ? 'none'
            : sh.swatchHex
        : '#181410';
      const sw = painted ? (sh.keepInkWhenDone ? 1.5 : 0.7) : 1.75 * (sh.strokeScale ?? 1);
      const fr = sh.fillRule === 'evenodd' ? ' fill-rule="evenodd"' : '';
      const tr = sh.transform ? ` transform="${esc(sh.transform)}"` : '';
      return `<path d="${esc(sh.d)}" fill="${esc(fill)}"${fr}${tr} stroke="${esc(stroke)}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
    })
    .join('');

  const decorXml = scene.decorations
    .map((dec) => {
      const tr = dec.transform ? ` transform="${esc(dec.transform)}"` : '';
      return `<path d="${esc(dec.d)}"${tr} fill="${esc(dec.fill ?? 'none')}" stroke="${esc(dec.strokeColor ?? '#181410')}" stroke-width="${dec.strokeWidth ?? 1.6}" stroke-opacity="${dec.opacity ?? 0.9}" stroke-linecap="round" stroke-linejoin="round"/>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}" width="${vw}" height="${vh}" shape-rendering="geometricPrecision"><defs>${gradXml}</defs><rect width="${vw}" height="${vh}" fill="#FAF6EE"/>${shapesXml}${decorXml}</svg>`;
}

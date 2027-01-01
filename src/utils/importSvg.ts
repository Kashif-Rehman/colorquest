import {
  LetterCode,
  PaletteDef,
  SceneCategory,
  SceneDef,
  SceneDifficulty,
  SwatchDef,
} from '../types';
import { indexToLetter } from '../data/palettes';
import type {
  PureVectorScene,
  VectorDecorStroke,
  VectorGradientDef,
  VectorShape,
} from '../data/vectorScenes';

export const SELECTABLE_SVG_CATEGORIES: Array<{ id: SceneCategory; label: string }> = [
  { id: 'vector', label: 'Vector HD' },
  { id: 'adventure', label: 'Adventure' },
  { id: 'map', label: 'Maps' },
  { id: 'nature', label: 'Nature' },
  { id: 'food', label: 'Food' },
  { id: 'interior', label: 'Interior' },
  { id: 'culture', label: 'Culture' },
  { id: 'animals', label: 'Animals' },
  { id: 'festives', label: 'Festives' },
  { id: 'space', label: 'Space' },
  { id: 'fantasy', label: 'Fantasy' },
  { id: 'travel', label: 'Travel' },
  { id: 'botanical', label: 'Botanical' },
  { id: 'ocean', label: 'Ocean' },
  { id: 'neon', label: 'Neon' },
  { id: 'architecture', label: 'Architecture' },
];

const SELECTABLE_SVG_CATEGORY_SET = new Set<SceneCategory>(
  SELECTABLE_SVG_CATEGORIES.map((c) => c.id)
);

const SVG_CATEGORY_LABEL_MAP = new Map<SceneCategory, string>(
  SELECTABLE_SVG_CATEGORIES.map((c) => [c.id, c.label])
);

export function isSelectableSvgCategory(value: unknown): value is SceneCategory {
  return typeof value === 'string' && SELECTABLE_SVG_CATEGORY_SET.has(value as SceneCategory);
}

export function getSvgCategoryLabel(category?: SceneCategory): string {
  if (!category) return 'Vector HD';
  return SVG_CATEGORY_LABEL_MAP.get(category) || 'Vector HD';
}

const STORAGE_KEY = 'colorquest_imported_svgs_v1';
const MAX_SWATCHES = 60;
const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per SVG file
const SVG_NS = 'http://www.w3.org/2000/svg';

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function lumOfHex(hex: string): number {
  const c = hex.replace('#', '');
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  const full = c.length === 3 ? c.split('').map((x) => x + x).join('') : c;
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function rgbDistSq(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

// Normalize any safe CSS color string to uppercase #RRGGBB using the browser's canvas color parser
let colorCtx: CanvasRenderingContext2D | null = null;
function normalizeColor(raw?: string | null, currentColor?: string): string | null {
  if (!raw) return null;
  let s = raw.trim();
  if (!s || s === 'none' || s === 'transparent' || s.startsWith('url(')) return null;
  if (s.toLowerCase() === 'currentcolor') {
    s = currentColor?.trim() && currentColor.trim().toLowerCase() !== 'currentcolor'
      ? currentColor.trim()
      : '#181410';
  }
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase();
  }
  if (/^#[0-9a-fA-F]{8}$/.test(s)) {
    const alpha = parseInt(s.slice(7, 9), 16);
    if (alpha <= 5) return null;
    return s.slice(0, 7).toUpperCase();
  }
  try {
    if (!colorCtx) {
      const c = document.createElement('canvas');
      c.width = 1;
      c.height = 1;
      colorCtx = c.getContext('2d');
    }
    if (!colorCtx) return null;
    colorCtx.fillStyle = '#010203';
    colorCtx.fillStyle = s;
    const out = String(colorCtx.fillStyle);
    if (out.startsWith('#') && out.length === 7) return out.toUpperCase();
    const m = out.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i);
    if (!m) return null;
    if (m[4] !== undefined && parseFloat(m[4]) <= 0.02) return null;
    const hex = (v: string) => Math.max(0, Math.min(255, Number(v))).toString(16).padStart(2, '0');
    return `#${hex(m[1])}${hex(m[2])}${hex(m[3])}`.toUpperCase();
  } catch {
    return null;
  }
}

function parseInlineStyle(styleAttr?: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!styleAttr) return out;
  for (const part of styleAttr.split(';')) {
    const idx = part.indexOf(':');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim().toLowerCase();
    const v = part.slice(idx + 1).trim().replace(/!important/i, '').trim();
    if (k && v) out[k] = v;
  }
  return out;
}

function parseSvgStyles(doc: Document): Map<string, Record<string, string>> {
  const rules = new Map<string, Record<string, string>>();
  const styleEls = Array.from(doc.querySelectorAll('style'));
  for (const el of styleEls) {
    const css = (el.textContent ?? '').replace(/\/\*[\s\S]*?\*\//g, '');
    const re = /([^{}]+)\{([^}]+)\}/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(css)) !== null) {
      const selectors = match[1].split(',');
      const decls = parseInlineStyle(match[2]);
      for (const rawSel of selectors) {
        const sel = rawSel.trim();
        if (!sel.startsWith('.') && !sel.startsWith('#')) continue;
        const prev = rules.get(sel) ?? {};
        rules.set(sel, { ...prev, ...decls });
      }
    }
  }
  return rules;
}

function getProp(
  el: Element,
  name: string,
  cssRules: Map<string, Record<string, string>>,
  inherited?: string
): string | undefined {
  const inline = parseInlineStyle(el.getAttribute('style'));
  if (inline[name] !== undefined) return inline[name];
  const attr = el.getAttribute(name);
  if (attr !== null && attr.trim() !== '') return attr.trim();

  const id = el.getAttribute('id');
  if (id) {
    const r = cssRules.get(`#${id}`);
    if (r?.[name] !== undefined) return r[name];
  }
  const cls = el.getAttribute('class');
  if (cls) {
    for (const c of cls.trim().split(/\s+/)) {
      const r = cssRules.get(`.${c}`);
      if (r?.[name] !== undefined) return r[name];
    }
  }
  return inherited;
}

function lenAttr(el: Element, name: string, refSize: number, fallback = 0): number {
  const v = el.getAttribute(name);
  if (v === null) return fallback;
  const trimmed = v.trim();
  if (!trimmed) return fallback;
  const parsed = parseFloat(trimmed);
  if (!Number.isFinite(parsed)) return fallback;
  if (trimmed.endsWith('%')) return (parsed / 100) * refSize;
  return parsed;
}

function primitiveToPathD(el: Element, vbW: number, vbH: number): string | null {
  const tag = el.tagName.toLowerCase();
  if (tag === 'path') {
    const d = el.getAttribute('d')?.trim();
    return d || null;
  }
  const diag = Math.hypot(vbW, vbH) / Math.SQRT2;
  if (tag === 'rect') {
    const x = lenAttr(el, 'x', vbW);
    const y = lenAttr(el, 'y', vbH);
    const w = lenAttr(el, 'width', vbW);
    const h = lenAttr(el, 'height', vbH);
    if (w <= 0 || h <= 0) return null;
    const rawRx = el.getAttribute('rx');
    const rawRy = el.getAttribute('ry');
    let rx = rawRx !== null ? lenAttr(el, 'rx', vbW) : rawRy !== null ? lenAttr(el, 'ry', vbH) : 0;
    let ry = rawRy !== null ? lenAttr(el, 'ry', vbH) : rawRx !== null ? lenAttr(el, 'rx', vbW) : 0;
    if (!Number.isFinite(rx)) rx = 0;
    if (!Number.isFinite(ry)) ry = 0;
    rx = Math.max(0, Math.min(rx, w / 2));
    ry = Math.max(0, Math.min(ry, h / 2));
    if (rx <= 0 || ry <= 0) {
      return `M${r1(x)} ${r1(y)}H${r1(x + w)}V${r1(y + h)}H${r1(x)}Z`;
    }
    return `M${r1(x + rx)} ${r1(y)}H${r1(x + w - rx)}A${r1(rx)} ${r1(ry)} 0 0 1 ${r1(x + w)} ${r1(y + ry)}V${r1(y + h - ry)}A${r1(rx)} ${r1(ry)} 0 0 1 ${r1(x + w - rx)} ${r1(y + h)}H${r1(x + rx)}A${r1(rx)} ${r1(ry)} 0 0 1 ${r1(x)} ${r1(y + h - ry)}V${r1(y + ry)}A${r1(rx)} ${r1(ry)} 0 0 1 ${r1(x + rx)} ${r1(y)}Z`;
  }
  if (tag === 'circle') {
    const cx = lenAttr(el, 'cx', vbW);
    const cy = lenAttr(el, 'cy', vbH);
    const r = lenAttr(el, 'r', diag);
    if (r <= 0) return null;
    return `M${r1(cx - r)} ${r1(cy)}A${r1(r)} ${r1(r)} 0 1 0 ${r1(cx + r)} ${r1(cy)}A${r1(r)} ${r1(r)} 0 1 0 ${r1(cx - r)} ${r1(cy)}Z`;
  }
  if (tag === 'ellipse') {
    const cx = lenAttr(el, 'cx', vbW);
    const cy = lenAttr(el, 'cy', vbH);
    const rx = lenAttr(el, 'rx', vbW);
    const ry = lenAttr(el, 'ry', vbH);
    if (rx <= 0 || ry <= 0) return null;
    return `M${r1(cx - rx)} ${r1(cy)}A${r1(rx)} ${r1(ry)} 0 1 0 ${r1(cx + rx)} ${r1(cy)}A${r1(rx)} ${r1(ry)} 0 1 0 ${r1(cx - rx)} ${r1(cy)}Z`;
  }
  if (tag === 'polygon' || tag === 'polyline') {
    const raw = (el.getAttribute('points') ?? '').trim();
    const nums = raw.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi);
    if (!nums || nums.length < 4) return null;
    const pts: string[] = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      pts.push(`${i === 0 ? 'M' : 'L'}${r1(parseFloat(nums[i]))} ${r1(parseFloat(nums[i + 1]))}`);
    }
    return tag === 'polygon' ? `${pts.join('')}Z` : pts.join('');
  }
  if (tag === 'line') {
    const x1 = lenAttr(el, 'x1', vbW);
    const y1 = lenAttr(el, 'y1', vbH);
    const x2 = lenAttr(el, 'x2', vbW);
    const y2 = lenAttr(el, 'y2', vbH);
    return `M${r1(x1)} ${r1(y1)}L${r1(x2)} ${r1(y2)}`;
  }
  return null;
}

function extractUrlId(val?: string | null): string | null {
  if (!val) return null;
  const m = val.match(/url\(\s*['"]?#([^'")\s]+)['"]?\s*\)/i);
  return m ? m[1] : null;
}

function parseGradients(
  doc: Document,
  prefix: string,
  cssRules: Map<string, Record<string, string>>
): { gradients: VectorGradientDef[]; idMap: Map<string, string>; hexMap: Map<string, string> } {
  const rawNodes = Array.from(doc.querySelectorAll('linearGradient, radialGradient'));
  const rawById = new Map<string, Element>();
  for (const node of rawNodes) {
    const id = node.getAttribute('id');
    if (id) rawById.set(id, node);
  }

  const gradients: VectorGradientDef[] = [];
  const idMap = new Map<string, string>();
  const hexMap = new Map<string, string>();

  const collectStops = (node: Element, depth = 0): Array<{ offset: string; color: string; opacity?: number }> => {
    const stops = Array.from(node.querySelectorAll('stop'));
    if (stops.length > 0) {
      return stops
        .map((st) => {
          const offset = st.getAttribute('offset')?.trim() || '0%';
          const color = normalizeColor(getProp(st, 'stop-color', cssRules)) ?? '#888888';
          const opRaw = getProp(st, 'stop-opacity', cssRules);
          const opacity = opRaw !== undefined ? Math.max(0, Math.min(1, parseFloat(opRaw))) : undefined;
          return { offset, color, opacity: opacity !== undefined && Number.isFinite(opacity) && opacity < 1 ? opacity : undefined };
        })
        .filter((s) => Boolean(s.color));
    }
    const href = node.getAttribute('href') || node.getAttribute('xlink:href');
    if (href && href.startsWith('#') && depth < 4) {
      const parent = rawById.get(href.slice(1));
      if (parent) return collectStops(parent, depth + 1);
    }
    return [];
  };

  for (const [rawId, node] of rawById.entries()) {
    const stops = collectStops(node);
    if (stops.length === 0) continue;
    const safeId = `${prefix}-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const isRadial = node.tagName.toLowerCase() === 'radialgradient';
    const def: VectorGradientDef = isRadial
      ? {
          id: safeId,
          kind: 'radial',
          cx: node.getAttribute('cx') ?? '50%',
          cy: node.getAttribute('cy') ?? '50%',
          r: node.getAttribute('r') ?? '50%',
          stops,
        }
      : {
          id: safeId,
          kind: 'linear',
          x1: node.getAttribute('x1') ?? '0%',
          y1: node.getAttribute('y1') ?? '0%',
          x2: node.getAttribute('x2') ?? '100%',
          y2: node.getAttribute('y2') ?? '0%',
          stops,
        };
    gradients.push(def);
    idMap.set(rawId, safeId);
    const mid = stops[Math.floor(stops.length / 2)]?.color ?? stops[0].color;
    hexMap.set(safeId, mid);
  }

  return { gradients, idMap, hexMap };
}

function combineTransforms(parent?: string, local?: string | null): string | undefined {
  const a = parent?.trim();
  const b = local?.trim();
  if (a && b) return `${a} ${b}`;
  return b || a || undefined;
}

function slugTitleFromFilename(filename: string): string {
  const base = filename.replace(/\.svg$/i, '').replace(/[_-]+/g, ' ').trim();
  if (!base) return 'Custom SVG Artwork';
  return base.replace(/\b\w/g, (ch) => ch.toUpperCase()).slice(0, 48);
}

function difficultyFromCount(count: number): SceneDifficulty {
  if (count <= 60) return 'Easy';
  if (count <= 140) return 'Medium';
  if (count <= 240) return 'Challenging';
  if (count <= 380) return 'Hard';
  return 'Master';
}

interface RawShape {
  d: string;
  fill: string;
  swatchHex: string;
  fillRule?: 'nonzero' | 'evenodd';
  transform?: string;
}

/**
 * Safely parse a user-supplied SVG file into a playable PureVectorScene.
 * Rejects dangerous elements (<script>, <foreignObject>, external URLs) and
 * measures exact interior label centers using SVG getBBox + getCTM + isPointInFill.
 */
export function parseSvgToPureVectorScene(svgText: string, filename = 'custom.svg'): PureVectorScene {
  if (!svgText || svgText.length > MAX_FILE_BYTES) {
    throw new Error('SVG file is too large (max 2 MB).');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const parseErr = doc.querySelector('parsererror');
  const root = doc.documentElement;
  if (parseErr || !root || root.tagName.toLowerCase() !== 'svg') {
    throw new Error('Invalid SVG file. Please upload a standard .svg drawing.');
  }

  // Extract viewBox or width/height dimensions
  let vbW = 1200;
  let vbH = 750;
  let vbX = 0;
  let vbY = 0;
  const vbRaw = root.getAttribute('viewBox');
  if (vbRaw) {
    const nums = vbRaw.trim().split(/[\s,]+/).map(Number);
    if (nums.length === 4 && nums.every(Number.isFinite) && nums[2] > 0 && nums[3] > 0) {
      [vbX, vbY, vbW, vbH] = nums;
    }
  } else {
    const w = parseFloat(root.getAttribute('width') ?? '');
    const h = parseFloat(root.getAttribute('height') ?? '');
    if (Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0) {
      vbW = w;
      vbH = h;
    }
  }

  const shortId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const prefix = `imp-${shortId}`;
  const cssRules = parseSvgStyles(doc);
  const { gradients, idMap: gradIdMap, hexMap: gradHexMap } = parseGradients(doc, prefix, cssRules);

  const rawShapes: RawShape[] = [];
  const decorations: VectorDecorStroke[] = [];
  const skipTags = new Set([
    'defs', 'style', 'script', 'foreignobject', 'iframe', 'title', 'desc', 'metadata',
    'clippath', 'mask', 'pattern', 'filter', 'marker', 'symbol', 'image', 'text', 'tspan',
  ]);

  // Walk DOM in exact paint order inheriting group styles & transforms
  const rootShift = vbX !== 0 || vbY !== 0 ? `translate(${-vbX} ${-vbY})` : undefined;

  const walk = (
    el: Element,
    ctx: {
      fill?: string;
      stroke?: string;
      strokeWidth?: string;
      color?: string;
      opacity: number;
      fillOpacity: number;
      strokeOpacity: number;
      fillRule?: string;
      transform?: string;
    }
  ) => {
    const tag = el.tagName.toLowerCase();
    if (skipTags.has(tag)) return;

    const display = getProp(el, 'display', cssRules);
    const visibility = getProp(el, 'visibility', cssRules);
    if (display === 'none' || visibility === 'hidden') return;

    const opStr = getProp(el, 'opacity', cssRules);
    const localOp = opStr !== undefined ? parseFloat(opStr) : 1;
    const opacity = ctx.opacity * (Number.isFinite(localOp) ? Math.max(0, Math.min(1, localOp)) : 1);
    if (opacity <= 0.02) return;

    const foStr = getProp(el, 'fill-opacity', cssRules);
    const localFo = foStr !== undefined ? parseFloat(foStr) : 1;
    const fillOpacity = ctx.fillOpacity * (Number.isFinite(localFo) ? Math.max(0, Math.min(1, localFo)) : 1);

    const soStr = getProp(el, 'stroke-opacity', cssRules);
    const localSo = soStr !== undefined ? parseFloat(soStr) : 1;
    const strokeOpacity = ctx.strokeOpacity * (Number.isFinite(localSo) ? Math.max(0, Math.min(1, localSo)) : 1);

    const nextCtx = {
      fill: getProp(el, 'fill', cssRules, ctx.fill),
      stroke: getProp(el, 'stroke', cssRules, ctx.stroke),
      strokeWidth: getProp(el, 'stroke-width', cssRules, ctx.strokeWidth),
      color: getProp(el, 'color', cssRules, ctx.color),
      opacity,
      fillOpacity,
      strokeOpacity,
      fillRule: getProp(el, 'fill-rule', cssRules, ctx.fillRule),
      transform: combineTransforms(ctx.transform, el.getAttribute('transform')),
    };

    const d = primitiveToPathD(el, vbW, vbH);
    if (d) {
      const fillRaw = nextCtx.fill ?? '#181410';
      const strokeRaw = nextCtx.stroke;
      const strokeHex = normalizeColor(strokeRaw, nextCtx.color);
      const sw = nextCtx.strokeWidth ? Math.max(0.5, parseFloat(nextCtx.strokeWidth) || 1.4) : 1.4;
      const urlId = extractUrlId(fillRaw);
      const isNoFill =
        fillRaw === 'none' ||
        fillRaw === 'transparent' ||
        tag === 'line' ||
        tag === 'polyline' ||
        opacity * fillOpacity <= 0.02;

      if (isNoFill) {
        if (strokeHex && opacity * strokeOpacity > 0.02) {
          decorations.push({
            d,
            strokeColor: strokeHex,
            strokeWidth: Math.min(4, sw),
            opacity: opacity * strokeOpacity,
            fill: 'none',
            transform: nextCtx.transform,
          });
        }
      } else if (urlId && gradIdMap.has(urlId)) {
        const mappedId = gradIdMap.get(urlId)!;
        const swatchHex = gradHexMap.get(mappedId) ?? '#888888';
        rawShapes.push({
          d,
          fill: `url(#${mappedId})`,
          swatchHex,
          fillRule: nextCtx.fillRule === 'evenodd' ? 'evenodd' : undefined,
          transform: nextCtx.transform,
        });
      } else {
        const hex = normalizeColor(fillRaw, nextCtx.color);
        if (hex) {
          rawShapes.push({
            d,
            fill: hex,
            swatchHex: hex,
            fillRule: nextCtx.fillRule === 'evenodd' ? 'evenodd' : undefined,
            transform: nextCtx.transform,
          });
        }
      }
      return;
    }

    for (const child of Array.from(el.children)) {
      walk(child, nextCtx);
    }
  };

  walk(root, {
    fill: undefined,
    stroke: undefined,
    color: undefined,
    opacity: 1,
    fillOpacity: 1,
    strokeOpacity: 1,
    transform: rootShift,
  });

  if (rawShapes.length === 0) {
    throw new Error('No paintable shapes were found in this SVG file.');
  }

  // Measure true transformed bounding box & interior label coordinates via hidden SVG
  const measureSvg = document.createElementNS(SVG_NS, 'svg');
  measureSvg.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);
  measureSvg.setAttribute('width', String(vbW));
  measureSvg.setAttribute('height', String(vbH));
  measureSvg.style.position = 'fixed';
  measureSvg.style.left = '-99999px';
  measureSvg.style.top = '-99999px';
  measureSvg.style.opacity = '0';
  measureSvg.style.pointerEvents = 'none';
  document.body.appendChild(measureSvg);

  const shapes: VectorShape[] = [];
  const baseScale = Math.max(vbW, vbH) / 1200;

  try {
    for (let i = 0; i < rawShapes.length; i++) {
      const rs = rawShapes[i];
      const pathEl = document.createElementNS(SVG_NS, 'path');
      pathEl.setAttribute('d', rs.d);
      if (rs.transform) pathEl.setAttribute('transform', rs.transform);
      if (rs.fillRule) pathEl.setAttribute('fill-rule', rs.fillRule);
      measureSvg.appendChild(pathEl);

      let lx = vbW * 0.5;
      let ly = vbH * 0.5;
      let lSize = Math.max(5 * baseScale, 10 * baseScale);
      let skipDegenerate = false;

      try {
        const bb = pathEl.getBBox();
        const ctm = pathEl.getCTM();
        const scaleFactor = ctm ? Math.max(0.05, Math.hypot(ctm.a, ctm.b)) : 1;
        const worldW = bb.width * scaleFactor;
        const worldH = bb.height * scaleFactor;

        if (bb.width <= 0 || bb.height <= 0 || worldW < 0.75 * baseScale || worldH < 0.75 * baseScale) {
          skipDegenerate = true;
        } else {
          let tx = bb.x + bb.width / 2;
          let ty = bb.y + bb.height / 2;
          // If midpoint isn't strictly inside a concave/donut shape, probe a 7x7 grid and pick the interior point farthest from bbox edges
          if (typeof pathEl.isPointInFill === 'function') {
            const pt = measureSvg.createSVGPoint();
            pt.x = tx;
            pt.y = ty;
            if (!pathEl.isPointInFill(pt)) {
              let bestScore = -1;
              for (const fy of [0.5, 0.36, 0.64, 0.24, 0.76, 0.14, 0.86]) {
                for (const fx of [0.5, 0.36, 0.64, 0.24, 0.76, 0.14, 0.86]) {
                  pt.x = bb.x + bb.width * fx;
                  pt.y = bb.y + bb.height * fy;
                  if (pathEl.isPointInFill(pt)) {
                    const score = Math.min(fx, 1 - fx) * Math.min(fy, 1 - fy);
                    if (score > bestScore) {
                      bestScore = score;
                      tx = pt.x;
                      ty = pt.y;
                    }
                  }
                }
              }
            }
          }
          if (ctm) {
            lx = ctm.a * tx + ctm.c * ty + ctm.e;
            ly = ctm.b * tx + ctm.d * ty + ctm.f;
          } else {
            lx = tx;
            ly = ty;
          }
          // Skip shapes completely outside visible canvas viewport
          if (lx < -vbW * 0.1 || lx > vbW * 1.1 || ly < -vbH * 0.1 || ly > vbH * 1.1) {
            skipDegenerate = true;
          }
          const minDim = Math.min(worldW, worldH);
          lSize = Math.max(3.6 * baseScale, Math.min(20 * baseScale, minDim * 0.28));
        }
      } catch {
        // Keep safe defaults if browser skips bbox for degenerate path
      } finally {
        measureSvg.removeChild(pathEl);
      }

      if (skipDegenerate) continue;

      shapes.push({
        id: shapes.length,
        letter: 'A' as LetterCode,
        name: `Region ${shapes.length + 1}`,
        d: rs.d,
        fill: rs.fill,
        swatchHex: rs.swatchHex,
        fillRule: rs.fillRule,
        transform: rs.transform,
        labelX: r1(Math.max(0, Math.min(vbW, lx))),
        labelY: r1(Math.max(0, Math.min(vbH, ly))),
        labelSize: r1(lSize),
        strokeScale: 0.72,
      });
    }
  } finally {
    if (measureSvg.parentNode) measureSvg.parentNode.removeChild(measureSvg);
  }

  if (shapes.length === 0) {
    throw new Error('No visible paintable shapes were found in this SVG file.');
  }

  const title = slugTitleFromFilename(filename);
  const difficulty = difficultyFromCount(shapes.length);
  const placeholderPalette: PaletteDef = {
    id: 'terracotta-teal',
    name: `${title} SVG`,
    subtitle: '0 exact SVG colors',
    previewHexes: [],
    swatches: [],
  };

  return normalizeCustomVectorScene({
    id: sanitizeCustomSceneId(`vec-custom-${shortId}`),
    title,
    shortTitle: title.slice(0, 22),
    subtitle: `Imported SVG artwork · ${shapes.length} vector regions`,
    description: `Custom uploaded SVG drawing with ${shapes.length} crisp zero-blur regions.`,
    difficulty,
    width: vbW,
    height: vbH,
    gradients,
    shapes,
    decorations,
    palette: placeholderPalette,
  });
}

const NEAR_DUP_DIST_SQ = 14 * 14; // Merge visually indistinguishable hexes (e.g. #FFFFFF vs #FEFEFE)

export function sanitizeCustomSceneId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
  if (cleaned.startsWith('vec-custom-') && cleaned.length > 11) return cleaned;
  return `vec-custom-${cleaned || Date.now().toString(36)}`.slice(0, 64);
}

/**
 * Re-normalize color numbering on any custom SVG (new or already saved in localStorage/cloud):
 * merges near-duplicate shades, drops unused swatches, re-indexes swatches strictly 1..K,
 * updates every shape's `letter` and `swatchHex`, and refreshes darkText contrast & bounds.
 */
export function normalizeCustomVectorScene(vs: PureVectorScene): PureVectorScene {
  const vbW = Number.isFinite(vs.width) && (vs.width ?? 0) > 0 ? (vs.width as number) : 1200;
  const vbH = Number.isFinite(vs.height) && (vs.height ?? 0) > 0 ? (vs.height as number) : 750;
  const baseScale = Math.max(vbW, vbH) / 1200;

  // 1. Canonicalize each shape's swatchHex and count frequency (so the most-used shade represents a cluster)
  const hexCounts = new Map<string, number>();
  const shapeHexes: string[] = [];
  for (const sh of vs.shapes) {
    const clean =
      normalizeColor(sh.swatchHex) ??
      (sh.fill && !sh.fill.startsWith('url(') ? normalizeColor(sh.fill) : null) ??
      '#888888';
    shapeHexes.push(clean);
    hexCounts.set(clean, (hexCounts.get(clean) ?? 0) + 1);
  }

  // 2. Greedy frequency-ordered clustering merges near-duplicate shades (#FEFEFE -> #FFFFFF)
  const sortedByFreq = Array.from(hexCounts.entries()).sort((a, b) => b[1] - a[1]);
  const clusters: Array<{ hex: string; rgb: [number, number, number] }> = [];
  const rawHexToCluster = new Map<string, string>();

  for (const [hex] of sortedByFreq) {
    const rgb = hexToRgb(hex);
    let matched: string | null = null;
    let bestDist = NEAR_DUP_DIST_SQ;
    for (const c of clusters) {
      const dist = rgbDistSq(rgb, c.rgb);
      if (dist < bestDist) {
        bestDist = dist;
        matched = c.hex;
      }
    }
    if (matched) {
      rawHexToCluster.set(hex, matched);
    } else {
      clusters.push({ hex, rgb });
      rawHexToCluster.set(hex, hex);
    }
  }

  // 3. Keep at most MAX_SWATCHES (60) distinct representative colors sorted smoothly by luminance
  let repHexes = clusters.map((c) => c.hex).sort((a, b) => lumOfHex(a) - lumOfHex(b));
  const clusterToFinalIdx = new Map<string, number>();

  if (repHexes.length <= MAX_SWATCHES) {
    repHexes.forEach((h, idx) => clusterToFinalIdx.set(h, idx));
  } else {
    const picked: string[] = [];
    for (let i = 0; i < MAX_SWATCHES; i++) {
      const idx = Math.round((i * (repHexes.length - 1)) / (MAX_SWATCHES - 1));
      picked.push(repHexes[idx]);
    }
    const pickedRgbs = picked.map(hexToRgb);
    for (const h of repHexes) {
      const rgb = hexToRgb(h);
      let bestIdx = 0;
      let bestD = Infinity;
      for (let i = 0; i < pickedRgbs.length; i++) {
        const d = rgbDistSq(rgb, pickedRgbs[i]);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      clusterToFinalIdx.set(h, bestIdx);
    }
    repHexes = picked;
  }

  // 4. Filter to only swatches actually referenced by >= 1 shape, then pack sequentially 1..K
  const usedOldIndices = new Set<number>();
  const shapeOldIdx = shapeHexes.map((h) => {
    const cHex = rawHexToCluster.get(h) ?? h;
    const idx = clusterToFinalIdx.get(cHex) ?? 0;
    usedOldIndices.add(idx);
    return idx;
  });

  const sortedUsed = Array.from(usedOldIndices).sort((a, b) => a - b);
  const oldToNewIdx = new Map<number, number>();
  const finalSwatches: SwatchDef[] = sortedUsed.map((oldIdx, newIdx) => {
    oldToNewIdx.set(oldIdx, newIdx);
    const hex = repHexes[oldIdx] ?? '#888888';
    return {
      letter: indexToLetter(newIdx + 1),
      name: `Color ${newIdx + 1}`,
      hex,
      darkText: lumOfHex(hex) > 152,
    };
  });

  // 5. Deduplicate exact stacked duplicate shapes (same path + transform + fill) and move full-canvas backdrop rects to back
  const seenKeys = new Set<string>();
  const dedupedRaw: Array<{ sh: VectorShape; oldIdx: number }> = [];
  for (let i = 0; i < vs.shapes.length; i++) {
    const sh = vs.shapes[i];
    const normD = sh.d.replace(/\s+/g, ' ').trim();
    const tr = (sh.transform ?? '').trim();
    const fillKey = sh.fill && sh.fill.startsWith('url(') ? sh.fill : String(shapeOldIdx[i]);
    const key = `${normD}|${tr}|${fillKey}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    dedupedRaw.push({ sh, oldIdx: shapeOldIdx[i] });
  }

  // Move any exact full-canvas solid rectangle backdrop sitting at index > 0 cleanly to the very back
  const isFullBackdrop = (d: string): boolean => {
    const m = d.replace(/\s+/g, ' ').trim().match(
      /^M\s*0\s*0\s*H\s*([\d.]+)\s*V\s*([\d.]+)\s*H\s*0\s*Z$/i
    );
    if (!m) return false;
    const w = parseFloat(m[1]);
    const h = parseFloat(m[2]);
    return w >= vbW * 0.92 && h >= vbH * 0.92;
  };
  const backdrops: typeof dedupedRaw = [];
  const foreground: typeof dedupedRaw = [];
  for (const item of dedupedRaw) {
    if (!item.sh.transform && isFullBackdrop(item.sh.d)) backdrops.push(item);
    else foreground.push(item);
  }
  const orderedRaw = [...backdrops, ...foreground];

  // 6. Remap every shape cleanly to sequential IDs & numbered swatch letters
  const shapes: VectorShape[] = orderedRaw.map(({ sh, oldIdx }, i) => {
    const newSwIdx = oldToNewIdx.get(oldIdx) ?? 0;
    const sw = finalSwatches[newSwIdx] ?? finalSwatches[0];
    const safeLabelSize =
      Number.isFinite(sh.labelSize) && sh.labelSize > 0
        ? Math.max(3.6 * baseScale, Math.min(24 * baseScale, sh.labelSize))
        : 8 * baseScale;
    return {
      ...sh,
      id: i,
      letter: sw.letter as LetterCode,
      swatchHex: sw.hex,
      fill: sh.fill && sh.fill.startsWith('url(') ? sh.fill : sw.hex,
      labelX: Number.isFinite(sh.labelX) ? Math.max(0, Math.min(vbW, sh.labelX)) : vbW * 0.5,
      labelY: Number.isFinite(sh.labelY) ? Math.max(0, Math.min(vbH, sh.labelY)) : vbH * 0.5,
      labelSize: r1(safeLabelSize),
    };
  });

  const safeTitle = (vs.title || 'Custom SVG Artwork').trim().slice(0, 80);
  const safeCategory: SceneCategory = isSelectableSvgCategory(vs.category) ? vs.category : 'vector';
  const palette: PaletteDef = {
    id: 'terracotta-teal',
    name: `${safeTitle} SVG`,
    subtitle: `${finalSwatches.length} exact SVG colors`,
    previewHexes: finalSwatches.slice(0, Math.min(4, finalSwatches.length)).map((s) => s.hex),
    swatches: finalSwatches,
  };

  return {
    ...vs,
    id: sanitizeCustomSceneId(vs.id),
    title: safeTitle,
    shortTitle: (vs.shortTitle || safeTitle).slice(0, 22),
    subtitle: `Vector HD artwork · ${shapes.length} vector regions`,
    description: `Crisp zero-blur vector artwork with ${shapes.length} regions and ${finalSwatches.length} numbered colors.`,
    difficulty: difficultyFromCount(shapes.length),
    category: safeCategory,
    width: vbW,
    height: vbH,
    shapes,
    palette,
  };
}

export function vectorSceneToSceneDef(
  vs: PureVectorScene,
  index = 0,
  isPublished = false
): SceneDef {
  const category: SceneCategory = isSelectableSvgCategory(vs.category) ? vs.category : 'vector';
  const categoryLabel = isPublished ? getSvgCategoryLabel(category) : 'My SVG';
  return {
    id: vs.id,
    title: vs.title,
    shortTitle: vs.shortTitle,
    subtitle: vs.subtitle,
    category,
    categoryLabel,
    letterRange: `1–${vs.palette.swatches.length}`,
    viewBox: `0 0 ${vs.width ?? 1200} ${vs.height ?? 750}`,
    vectorSceneId: vs.id,
    stage: index + 1,
    difficulty: vs.difficulty,
    description: vs.description,
    regions: [],
    decorations: [],
  };
}

export function loadImportedVectorScenes(): PureVectorScene[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed
      .filter(
        (item): item is PureVectorScene =>
          Boolean(item && typeof item.id === 'string' && Array.isArray(item.shapes) && item.shapes.length > 0 && item.palette)
      )
      .map(normalizeCustomVectorScene);
    // Persist the cleaned/renumbered version back so subsequent loads stay consistent
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    } catch {
      // Ignore quota errors on rewrite
    }
    return cleaned;
  } catch {
    return [];
  }
}

export function saveImportedVectorScenes(list: PureVectorScene[]): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function exportCustomSvgsBackupJson(list: PureVectorScene[]): void {
  const payload = JSON.stringify(list, null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `colorquest-custom-svgs-${list.length}.json`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

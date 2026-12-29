/**
 * Build a crisp, halo-free 2x HD photo canvas using separable anti-ringing Catmull-Rom
 * bicubic upscaling plus a subtle local-clamped luminance clarity finish.
 * Preserves true photo hues and flat-region bit fidelity while eliminating bilinear
 * blur when users zoom into painted photos up to 2000%.
 */

export const PAINT_W = 2752;
export const PAINT_H = 1536;

interface Tap4 {
  i0: number;
  i1: number;
  i2: number;
  i3: number;
  w0: number;
  w1: number;
  w2: number;
  w3: number;
}

function clampInt(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Precompute 4-tap Catmull-Rom (a = -0.5) resampling weights along one axis. */
function buildCatmullRomTaps(srcLen: number, dstLen: number): Tap4[] {
  const taps = new Array<Tap4>(dstLen);
  const scale = srcLen / dstLen;
  for (let d = 0; d < dstLen; d++) {
    const srcPos = (d + 0.5) * scale - 0.5;
    const base = Math.floor(srcPos);
    const t = srcPos - base;
    const t2 = t * t;
    const t3 = t2 * t;
    // Catmull-Rom spline weights (sum to 1.0)
    const w0 = -0.5 * t + t2 - 0.5 * t3;
    const w1 = 1 - 2.5 * t2 + 1.5 * t3;
    const w2 = 0.5 * t + 2 * t2 - 1.5 * t3;
    const w3 = -0.5 * t2 + 0.5 * t3;
    taps[d] = {
      i0: clampInt(base - 1, 0, srcLen - 1),
      i1: clampInt(base, 0, srcLen - 1),
      i2: clampInt(base + 1, 0, srcLen - 1),
      i3: clampInt(base + 2, 0, srcLen - 1),
      w0,
      w1,
      w2,
      w3,
    };
  }
  return taps;
}

export function buildCrispPhotoCanvas(
  img: HTMLImageElement,
  targetW = PAINT_W,
  targetH = PAINT_H
): HTMLCanvasElement {
  const srcW = Math.max(1, img.naturalWidth || img.width || targetW);
  const srcH = Math.max(1, img.naturalHeight || img.height || targetH);

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const outCtx = out.getContext('2d');
  if (!outCtx) return out;

  // Read native-resolution image pixels without downscaling first
  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) {
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(img, 0, 0, targetW, targetH);
    return out;
  }
  srcCtx.drawImage(img, 0, 0, srcW, srcH);

  let srcData: Uint8ClampedArray;
  try {
    srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;
  } catch {
    // Tainted cross-origin fallback
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(img, 0, 0, targetW, targetH);
    return out;
  }

  // Pass 1: Horizontal anti-ringing Catmull-Rom (srcW x srcH -> targetW x srcH)
  const xTaps = buildCatmullRomTaps(srcW, targetW);
  const midBuf = new Float32Array(targetW * srcH * 3);
  for (let y = 0; y < srcH; y++) {
    const srcRow = y * srcW * 4;
    const dstRow = y * targetW * 3;
    for (let x = 0; x < targetW; x++) {
      const tap = xTaps[x];
      const o0 = srcRow + tap.i0 * 4;
      const o1 = srcRow + tap.i1 * 4;
      const o2 = srcRow + tap.i2 * 4;
      const o3 = srcRow + tap.i3 * 4;
      const d = dstRow + x * 3;

      for (let c = 0; c < 3; c++) {
        const s0 = srcData[o0 + c];
        const s1 = srcData[o1 + c];
        const s2 = srcData[o2 + c];
        const s3 = srcData[o3 + c];
        const v = s0 * tap.w0 + s1 * tap.w1 + s2 * tap.w2 + s3 * tap.w3;
        // Anti-ringing clamp to inner taps keeps edges razor crisp with zero bright/dark halos
        const lo = s1 < s2 ? s1 : s2;
        const hi = s1 > s2 ? s1 : s2;
        const pad = (hi - lo) * 0.14;
        midBuf[d + c] = v < lo - pad ? lo - pad : v > hi + pad ? hi + pad : v;
      }
    }
  }

  // Pass 2: Vertical anti-ringing Catmull-Rom (targetW x srcH -> targetW x targetH)
  const yTaps = buildCatmullRomTaps(srcH, targetH);
  const dstImg = outCtx.createImageData(targetW, targetH);
  const dst = dstImg.data;
  const rowStride = targetW * 3;

  for (let y = 0; y < targetH; y++) {
    const tap = yTaps[y];
    const r0 = tap.i0 * rowStride;
    const r1 = tap.i1 * rowStride;
    const r2 = tap.i2 * rowStride;
    const r3 = tap.i3 * rowStride;
    const dRow = y * targetW * 4;

    for (let x = 0; x < targetW; x++) {
      const m = x * 3;
      const o0 = r0 + m;
      const o1 = r1 + m;
      const o2 = r2 + m;
      const o3 = r3 + m;
      const p = dRow + x * 4;

      for (let c = 0; c < 3; c++) {
        const s0 = midBuf[o0 + c];
        const s1 = midBuf[o1 + c];
        const s2 = midBuf[o2 + c];
        const s3 = midBuf[o3 + c];
        const v = s0 * tap.w0 + s1 * tap.w1 + s2 * tap.w2 + s3 * tap.w3;
        const lo = s1 < s2 ? s1 : s2;
        const hi = s1 > s2 ? s1 : s2;
        const pad = (hi - lo) * 0.14;
        const cl = v < lo - pad ? lo - pad : v > hi + pad ? hi + pad : v;
        dst[p + c] = cl < 0 ? 0 : cl > 255 ? 255 : (cl + 0.5) | 0;
      }
      dst[p + 3] = 255;
    }
  }

  // Pass 3: Subtle halo-free luminance micro-clarity (0 color/hue drift on flat areas)
  // Uses a fast 3x3 cross blur delta clamped strictly so zero ringing appears at zoom.
  const lum = new Float32Array(targetW * targetH);
  for (let i = 0; i < lum.length; i++) {
    const p = i * 4;
    lum[i] = 0.299 * dst[p] + 0.587 * dst[p + 1] + 0.114 * dst[p + 2];
  }

  const amount = 0.28;
  for (let y = 1; y < targetH - 1; y++) {
    const row = y * targetW;
    for (let x = 1; x < targetW - 1; x++) {
      const i = row + x;
      const cLum = lum[i];
      const l = lum[i - 1];
      const r = lum[i + 1];
      const t = lum[i - targetW];
      const b = lum[i + targetW];
      const avg = (l + r + t + b) * 0.25;
      const diff = cLum - avg;
      // Skip noise / flat areas so pure color regions remain 100% untouched
      if (diff > -1.2 && diff < 1.2) continue;

      let d = diff * amount;
      const maxD = d > 0 ? Math.max(cLum, l, r, t, b) - cLum : Math.min(cLum, l, r, t, b) - cLum;
      if (d > 0 && d > maxD) d = maxD;
      else if (d < 0 && d < maxD) d = maxD;
      // Softly cap max shift to preserve exact perceived tone
      if (d > 14) d = 14;
      else if (d < -14) d = -14;

      const p = i * 4;
      const nr = dst[p] + d;
      const ng = dst[p + 1] + d;
      const nb = dst[p + 2] + d;
      dst[p] = nr < 0 ? 0 : nr > 255 ? 255 : (nr + 0.5) | 0;
      dst[p + 1] = ng < 0 ? 0 : ng > 255 ? 255 : (ng + 0.5) | 0;
      dst[p + 2] = nb < 0 ? 0 : nb > 255 ? 255 : (nb + 0.5) | 0;
    }
  }

  outCtx.putImageData(dstImg, 0, 0);
  return out;
}

/**
 * PaintEngine — the pixel side of the app.
 *
 * Design notes worth knowing before editing:
 *
 * 1. Masks are EXCLUSIVE. A pixel belongs to at most one region, tracked in a
 *    single `owner` map (Int8, -1 = untouched) plus an 8-bit `coverage` map for
 *    anti-aliased edges. This removes every layer-ordering question and makes
 *    the composite a single pass.
 *
 * 2. Selection distance is measured in CIE L*a*b* with the lightness term
 *    deliberately DE-weighted (WEIGHT_L below). A sunlit wall and the same wall
 *    in shadow differ hugely in L* but barely in a* and b*, so down-weighting
 *    L* lets one click take the whole wall instead of stopping at the shadow
 *    line.
 *
 * 3. Recolouring keeps the original luminance ratio per pixel. Every pixel is
 *    rendered as `target * (pixelLuma / regionMeanLuma)` in linear light, with a
 *    soft shoulder above 1.0 so highlights roll toward white instead of
 *    clipping. That preserves brick texture, shingle grain and shadows — the
 *    difference between "painted" and "filled in with a paint bucket".
 */

import {
  LINEAR_TO_SRGB8,
  SRGB8_TO_LINEAR,
  hexToLinearRgb,
  linearLuminance,
  rgbToHex,
  srgbToLab,
} from "./color";
import type { Bbox } from "./types";

export const MAX_SLOTS = 12;

/** Longest edge we keep. Bigger is sharper but every buffer scales with it. */
export const MAX_DIM = 1800;

/** How much a lightness difference counts vs a chroma difference, when selecting. */
const WEIGHT_L = 0.32;

export interface RenderRegion {
  slot: number;
  color: string;
  intensity: number;
  visible: boolean;
}

export interface MaskSnapshot {
  runs: Int32Array;
}

export type MergeMode = "add" | "subtract";

function clampInt(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class PaintEngine {
  width = 0;
  height = 0;
  loaded = false;

  /** Original pixels, RGBA. */
  base = new Uint8ClampedArray(0);
  /** Composited result, RGBA. */
  out = new Uint8ClampedArray(0);

  owner = new Int8Array(0);
  coverage = new Uint8Array(0);

  private lum = new Float32Array(0);
  private lab = new Float32Array(0);
  private sel = new Uint8Array(0);
  private tmp = new Float32Array(0);
  private visit = new Int32Array(0);
  private stack = new Int32Array(0);
  private gen = 0;

  private bboxes: Array<Bbox | null> = new Array(MAX_SLOTS).fill(null);
  private meanCache = new Float32Array(MAX_SLOTS);
  private meanDirty = new Array<boolean>(MAX_SLOTS).fill(true);

  /* --------------------------------------------------------------- load */

  load(img: ImageData): void {
    const { width: w, height: h } = img;
    const n = w * h;

    this.width = w;
    this.height = h;
    this.base = new Uint8ClampedArray(img.data);
    this.out = new Uint8ClampedArray(img.data);

    this.owner = new Int8Array(n).fill(-1);
    this.coverage = new Uint8Array(n);
    this.lum = new Float32Array(n);
    this.lab = new Float32Array(n * 3);
    this.sel = new Uint8Array(n);
    this.tmp = new Float32Array(n);
    this.visit = new Int32Array(n);
    this.stack = new Int32Array(n);
    this.gen = 0;

    const d = this.base;
    const lab = this.lab;
    const lum = this.lum;

    // Luminance comes from the untouched pixels — that is the texture we want
    // to preserve when recolouring.
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      lum[i] = linearLuminance(
        SRGB8_TO_LINEAR[d[p]],
        SRGB8_TO_LINEAR[d[p + 1]],
        SRGB8_TO_LINEAR[d[p + 2]],
      );
    }

    // Selection, however, compares against a lightly denoised copy. Sensor
    // noise and JPEG artefacts push individual pixels across the tolerance
    // threshold, which makes the wand return speckled, holey edges. Blurring
    // only the comparison data gives clean boundaries without softening the
    // recoloured result at all.
    const smooth = boxBlurRgb(d, w, h, 1);
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      srgbToLab(smooth[o], smooth[o + 1], smooth[o + 2], lab, o);
    }

    this.bboxes = new Array(MAX_SLOTS).fill(null);
    this.meanDirty = new Array<boolean>(MAX_SLOTS).fill(true);
    this.loaded = true;
  }

  /** Hex of the untouched source pixel — the eyedropper. */
  pickBase(x: number, y: number): string {
    const i = (y * this.width + x) * 4;
    return rgbToHex(this.base[i], this.base[i + 1], this.base[i + 2]);
  }

  /* ---------------------------------------------------------- selection */

  /**
   * Flood/global select similar pixels into the scratch `sel` buffer.
   * Returns the bounding box of what was selected, or null if nothing matched.
   */
  selectSimilar(
    sx: number,
    sy: number,
    tolerance: number,
    contiguous: boolean,
  ): Bbox | null {
    const w = this.width;
    const h = this.height;
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) return null;

    const lab = this.lab;
    const sel = this.sel;
    sel.fill(0);

    const si = sy * w + sx;
    const L0 = lab[si * 3];
    const A0 = lab[si * 3 + 1];
    const B0 = lab[si * 3 + 2];

    // tolerance 0..100 -> radius in Lab units
    const maxD = tolerance * 0.62;
    const maxD2 = maxD * maxD;

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;

    if (!contiguous) {
      const n = w * h;
      for (let i = 0; i < n; i++) {
        const o = i * 3;
        const dL = lab[o] - L0;
        const dA = lab[o + 1] - A0;
        const dB = lab[o + 2] - B0;
        if (WEIGHT_L * dL * dL + dA * dA + dB * dB <= maxD2) {
          sel[i] = 255;
          const y = (i / w) | 0;
          const x = i - y * w;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      return maxX < 0 ? null : { x0: minX, y0: minY, x1: maxX, y1: maxY };
    }

    // Scanline flood fill. `visit` uses a generation counter so we never
    // have to clear it between fills.
    const visit = this.visit;
    const stack = this.stack;
    const g = ++this.gen;
    let sp = 0;

    stack[sp++] = si;
    visit[si] = g;

    while (sp > 0) {
      const i = stack[--sp];
      const y = (i / w) | 0;
      const row = y * w;

      let xl = i - row;
      while (xl > 0) {
        const o = (row + xl - 1) * 3;
        const dL = lab[o] - L0;
        const dA = lab[o + 1] - A0;
        const dB = lab[o + 2] - B0;
        if (WEIGHT_L * dL * dL + dA * dA + dB * dB > maxD2) break;
        xl--;
        visit[row + xl] = g;
      }

      let xr = i - row;
      while (xr < w - 1) {
        const o = (row + xr + 1) * 3;
        const dL = lab[o] - L0;
        const dA = lab[o + 1] - A0;
        const dB = lab[o + 2] - B0;
        if (WEIGHT_L * dL * dL + dA * dA + dB * dB > maxD2) break;
        xr++;
        visit[row + xr] = g;
      }

      for (let x = xl; x <= xr; x++) sel[row + x] = 255;
      if (xl < minX) minX = xl;
      if (xr > maxX) maxX = xr;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (y > 0) {
        const nr = row - w;
        for (let x = xl; x <= xr; x++) {
          const ni = nr + x;
          if (visit[ni] === g) continue;
          const o = ni * 3;
          const dL = lab[o] - L0;
          const dA = lab[o + 1] - A0;
          const dB = lab[o + 2] - B0;
          if (WEIGHT_L * dL * dL + dA * dA + dB * dB <= maxD2) {
            visit[ni] = g;
            stack[sp++] = ni;
          }
        }
      }
      if (y < h - 1) {
        const nr = row + w;
        for (let x = xl; x <= xr; x++) {
          const ni = nr + x;
          if (visit[ni] === g) continue;
          const o = ni * 3;
          const dL = lab[o] - L0;
          const dA = lab[o + 1] - A0;
          const dB = lab[o + 2] - B0;
          if (WEIGHT_L * dL * dL + dA * dA + dB * dB <= maxD2) {
            visit[ni] = g;
            stack[sp++] = ni;
          }
        }
      }
    }

    return maxX < 0 ? null : { x0: minX, y0: minY, x1: maxX, y1: maxY };
  }

  /**
   * Box-blur the scratch selection so its edge becomes a coverage ramp.
   * Returns the grown bounding box.
   */
  private featherSel(bbox: Bbox, radius: number): Bbox {
    const w = this.width;
    const h = this.height;
    const r = Math.round(radius);
    if (r <= 0) return bbox;

    const x0 = clampInt(bbox.x0 - r, 0, w - 1);
    const x1 = clampInt(bbox.x1 + r, 0, w - 1);
    const y0 = clampInt(bbox.y0 - r, 0, h - 1);
    const y1 = clampInt(bbox.y1 + r, 0, h - 1);

    const sel = this.sel;
    const tmp = this.tmp;
    const win = 2 * r + 1;

    // horizontal pass -> tmp (running sums)
    for (let y = y0; y <= y1; y++) {
      const row = y * w;
      let sum = 0;
      for (let k = x0 - r; k <= x0 + r; k++) sum += sel[row + clampInt(k, 0, w - 1)];
      tmp[row + x0] = sum;
      for (let x = x0 + 1; x <= x1; x++) {
        sum += sel[row + clampInt(x + r, 0, w - 1)];
        sum -= sel[row + clampInt(x - r - 1, 0, w - 1)];
        tmp[row + x] = sum;
      }
    }

    // vertical pass -> sel
    const norm = 1 / (win * win);
    for (let x = x0; x <= x1; x++) {
      let sum = 0;
      for (let k = y0 - r; k <= y0 + r; k++) sum += tmp[clampInt(k, y0, y1) * w + x];
      sel[y0 * w + x] = Math.round(sum * norm);
      for (let y = y0 + 1; y <= y1; y++) {
        sum += tmp[clampInt(y + r, y0, y1) * w + x];
        sum -= tmp[clampInt(y - r - 1, y0, y1) * w + x];
        sel[y * w + x] = Math.round(sum * norm);
      }
    }

    return { x0, y0, x1, y1 };
  }

  /** Commit the scratch selection into a region's mask. */
  private mergeSel(slot: number, mode: MergeMode, bbox: Bbox): void {
    const w = this.width;
    const sel = this.sel;
    const owner = this.owner;
    const cov = this.coverage;

    for (let y = bbox.y0; y <= bbox.y1; y++) {
      const row = y * w;
      for (let x = bbox.x0; x <= bbox.x1; x++) {
        const i = row + x;
        const c = sel[i];
        if (c === 0) continue;

        if (mode === "add") {
          if (owner[i] === slot) {
            if (c > cov[i]) cov[i] = c;
          } else if (c >= cov[i]) {
            // The more confident claim wins the pixel.
            const prev = owner[i];
            owner[i] = slot;
            cov[i] = c;
            if (prev >= 0) this.meanDirty[prev] = true;
          }
        } else if (owner[i] === slot) {
          const nv = cov[i] - c;
          if (nv <= 0) {
            owner[i] = -1;
            cov[i] = 0;
          } else {
            cov[i] = nv;
          }
        }
      }
    }

    if (mode === "add") this.growBbox(slot, bbox);
    this.meanDirty[slot] = true;
  }

  /** One magic-wand click. Returns the affected bbox for a partial re-render. */
  wand(
    sx: number,
    sy: number,
    opts: {
      slot: number;
      tolerance: number;
      contiguous: boolean;
      feather: number;
      mode: MergeMode;
    },
  ): Bbox | null {
    const hit = this.selectSimilar(sx, sy, opts.tolerance, opts.contiguous);
    if (!hit) return null;
    const grown = this.featherSel(hit, opts.feather);
    this.mergeSel(opts.slot, opts.mode, grown);
    return grown;
  }

  /* ------------------------------------------------------------- brush */

  /** Soft round stamp swept from (x0,y0) to (x1,y1). */
  stampLine(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    opts: {
      slot: number;
      radius: number;
      hardness: number;
      mode: MergeMode;
    },
  ): Bbox | null {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const step = Math.max(1, opts.radius * 0.25);
    const steps = Math.max(1, Math.ceil(dist / step));

    let box: Bbox | null = null;
    for (let s = 0; s <= steps; s++) {
      const t = steps === 0 ? 0 : s / steps;
      const b = this.stamp(
        Math.round(x0 + (x1 - x0) * t),
        Math.round(y0 + (y1 - y0) * t),
        opts,
      );
      box = unionBbox(box, b);
    }
    return box;
  }

  private stamp(
    cx: number,
    cy: number,
    opts: { slot: number; radius: number; hardness: number; mode: MergeMode },
  ): Bbox | null {
    const w = this.width;
    const h = this.height;
    const r = Math.max(1, opts.radius);
    const owner = this.owner;
    const cov = this.coverage;

    const x0 = clampInt(Math.floor(cx - r), 0, w - 1);
    const x1 = clampInt(Math.ceil(cx + r), 0, w - 1);
    const y0 = clampInt(Math.floor(cy - r), 0, h - 1);
    const y1 = clampInt(Math.ceil(cy + r), 0, h - 1);
    if (x1 < x0 || y1 < y0) return null;

    const inner = r * clampInt(opts.hardness, 0, 0.98);
    const ramp = Math.max(0.0001, r - inner);

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const row = y * w;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > r) continue;
        const a = d <= inner ? 1 : 1 - (d - inner) / ramp;
        const c = Math.round(a * 255);
        if (c <= 0) continue;
        const i = row + x;

        if (opts.mode === "add") {
          if (owner[i] === opts.slot) {
            if (c > cov[i]) cov[i] = c;
          } else if (c >= cov[i]) {
            const prev = owner[i];
            owner[i] = opts.slot;
            cov[i] = c;
            if (prev >= 0) this.meanDirty[prev] = true;
          }
        } else if (owner[i] === opts.slot) {
          const nv = cov[i] - c;
          if (nv <= 0) {
            owner[i] = -1;
            cov[i] = 0;
          } else {
            cov[i] = nv;
          }
        }
      }
    }

    const box = { x0, y0, x1, y1 };
    if (opts.mode === "add") this.growBbox(opts.slot, box);
    this.meanDirty[opts.slot] = true;
    return box;
  }

  /* -------------------------------------------------------- bookkeeping */

  private growBbox(slot: number, b: Bbox): void {
    const cur = this.bboxes[slot];
    this.bboxes[slot] = cur ? unionBbox(cur, b)! : { ...b };
  }

  bboxOf(slot: number): Bbox | null {
    return this.bboxes[slot];
  }

  clearSlot(slot: number): Bbox | null {
    const bb = this.bboxes[slot];
    if (!bb) return null;
    const w = this.width;
    const bx0 = bb.x0;
    const bx1 = bb.x1;
    for (let y = bb.y0; y <= bb.y1; y++) {
      const row = y * w;
      for (let x = bx0; x <= bx1; x++) {
        const i = row + x;
        if (this.owner[i] === slot) {
          this.owner[i] = -1;
          this.coverage[i] = 0;
        }
      }
    }
    this.bboxes[slot] = null;
    this.meanDirty[slot] = true;
    return bb;
  }

  clearAll(): void {
    this.owner.fill(-1);
    this.coverage.fill(0);
    this.bboxes = new Array(MAX_SLOTS).fill(null);
    this.meanDirty = new Array<boolean>(MAX_SLOTS).fill(true);
  }

  /** Number of pixels a region owns — drives the "empty region" hint in the UI. */
  pixelCount(slot: number): number {
    const bb = this.bboxes[slot];
    if (!bb) return 0;
    const w = this.width;
    let n = 0;
    for (let y = bb.y0; y <= bb.y1; y++) {
      const row = y * w;
      for (let x = bb.x0; x <= bb.x1; x++) if (this.owner[row + x] === slot) n++;
    }
    return n;
  }

  private meanLumOf(slot: number): number {
    if (!this.meanDirty[slot]) return this.meanCache[slot];

    const bb = this.bboxes[slot];
    let mean = 0.45;
    if (bb) {
      const w = this.width;
      const bx0 = bb.x0;
      const bx1 = bb.x1;
      let sw = 0;
      let sl = 0;
      for (let y = bb.y0; y <= bb.y1; y++) {
        const row = y * w;
        for (let x = bx0; x <= bx1; x++) {
          const i = row + x;
          if (this.owner[i] !== slot) continue;
          const wgt = this.coverage[i] / 255;
          sw += wgt;
          sl += this.lum[i] * wgt;
        }
      }
      if (sw > 0) mean = sl / sw;
    }
    // Guard against a near-black region blowing the ratio up to infinity.
    mean = Math.max(0.012, mean);
    this.meanCache[slot] = mean;
    this.meanDirty[slot] = false;
    return mean;
  }

  /* ------------------------------------------------------------ render */

  /**
   * Composite into `out`. Pass `limit` to only repaint a rectangle — used when
   * only one region's colour changed, which keeps colour-slider drags smooth.
   */
  render(regions: RenderRegion[], limit?: Bbox | null): void {
    if (!this.loaded) return;

    const w = this.width;
    const h = this.height;

    const cr = new Float32Array(MAX_SLOTS);
    const cg = new Float32Array(MAX_SLOTS);
    const cb = new Float32Array(MAX_SLOTS);
    const inten = new Float32Array(MAX_SLOTS);
    const mean = new Float32Array(MAX_SLOTS);
    const active = new Uint8Array(MAX_SLOTS);

    for (const r of regions) {
      if (!r.visible || r.slot < 0 || r.slot >= MAX_SLOTS) continue;
      const [lr, lg, lb] = hexToLinearRgb(r.color);
      cr[r.slot] = lr;
      cg[r.slot] = lg;
      cb[r.slot] = lb;
      inten[r.slot] = r.intensity;
      mean[r.slot] = this.meanLumOf(r.slot);
      active[r.slot] = 1;
    }

    const x0 = limit ? clampInt(limit.x0, 0, w - 1) : 0;
    const x1 = limit ? clampInt(limit.x1, 0, w - 1) : w - 1;
    const y0 = limit ? clampInt(limit.y0, 0, h - 1) : 0;
    const y1 = limit ? clampInt(limit.y1, 0, h - 1) : h - 1;

    const base = this.base;
    const out = this.out;
    const owner = this.owner;
    const cov = this.coverage;
    const lum = this.lum;
    const lut = LINEAR_TO_SRGB8;

    for (let y = y0; y <= y1; y++) {
      const row = y * w;
      for (let x = x0; x <= x1; x++) {
        const i = row + x;
        const p = i * 4;
        const o = owner[i];

        if (o < 0 || active[o] === 0) {
          out[p] = base[p];
          out[p + 1] = base[p + 1];
          out[p + 2] = base[p + 2];
          out[p + 3] = 255;
          continue;
        }

        const a = (cov[i] / 255) * inten[o];
        if (a <= 0.001) {
          out[p] = base[p];
          out[p + 1] = base[p + 1];
          out[p + 2] = base[p + 2];
          out[p + 3] = 255;
          continue;
        }

        // Shading ratio: how bright is this pixel relative to its region?
        const s = lum[i] / mean[o];

        let lr: number;
        let lg: number;
        let lb: number;
        if (s <= 1) {
          lr = cr[o] * s;
          lg = cg[o] * s;
          lb = cb[o] * s;
        } else {
          // Soft shoulder: highlights approach white without clipping hard.
          const k = 1 - 1 / s;
          lr = cr[o] + (1 - cr[o]) * k;
          lg = cg[o] + (1 - cg[o]) * k;
          lb = cb[o] + (1 - cb[o]) * k;
        }

        const nr = lut[lr <= 0 ? 0 : lr >= 1 ? 4095 : (lr * 4095) | 0];
        const ng = lut[lg <= 0 ? 0 : lg >= 1 ? 4095 : (lg * 4095) | 0];
        const nb = lut[lb <= 0 ? 0 : lb >= 1 ? 4095 : (lb * 4095) | 0];

        out[p] = base[p] + (nr - base[p]) * a;
        out[p + 1] = base[p + 1] + (ng - base[p + 1]) * a;
        out[p + 2] = base[p + 2] + (nb - base[p + 2]) * a;
        out[p + 3] = 255;
      }
    }
  }

  /* ----------------------------------------------------------- history */

  /**
   * Run-length encode owner+coverage. Masks are large but extremely uniform,
   * so this typically compresses 50-500x — cheap enough for a deep undo stack.
   */
  snapshot(): MaskSnapshot {
    const n = this.width * this.height;
    if (n === 0) return { runs: new Int32Array(0) };

    const owner = this.owner;
    const cov = this.coverage;
    const runs: number[] = [];

    let prev = ((owner[0] + 1) << 8) | cov[0];
    let count = 1;
    for (let i = 1; i < n; i++) {
      const v = ((owner[i] + 1) << 8) | cov[i];
      if (v === prev) {
        count++;
      } else {
        runs.push(prev, count);
        prev = v;
        count = 1;
      }
    }
    runs.push(prev, count);
    return { runs: Int32Array.from(runs) };
  }

  restore(snap: MaskSnapshot): void {
    const owner = this.owner;
    const cov = this.coverage;
    const n = this.width * this.height;
    const runs = snap.runs;

    let i = 0;
    for (let k = 0; k < runs.length; k += 2) {
      const v = runs[k];
      const c = runs[k + 1];
      const o = (v >> 8) - 1;
      const cv = v & 255;
      const end = Math.min(n, i + c);
      for (; i < end; i++) {
        owner[i] = o;
        cov[i] = cv;
      }
    }

    this.recomputeBboxes();
    this.meanDirty = new Array<boolean>(MAX_SLOTS).fill(true);
  }

  private recomputeBboxes(): void {
    const w = this.width;
    const h = this.height;
    const owner = this.owner;

    const minX = new Int32Array(MAX_SLOTS).fill(w);
    const minY = new Int32Array(MAX_SLOTS).fill(h);
    const maxX = new Int32Array(MAX_SLOTS).fill(-1);
    const maxY = new Int32Array(MAX_SLOTS).fill(-1);

    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const o = owner[row + x];
        if (o < 0) continue;
        if (x < minX[o]) minX[o] = x;
        if (x > maxX[o]) maxX[o] = x;
        if (y < minY[o]) minY[o] = y;
        if (y > maxY[o]) maxY[o] = y;
      }
    }

    for (let s = 0; s < MAX_SLOTS; s++) {
      this.bboxes[s] =
        maxX[s] < 0 ? null : { x0: minX[s], y0: minY[s], x1: maxX[s], y1: maxY[s] };
    }
  }
}

/**
 * Separable box blur over the RGB channels of an RGBA buffer.
 * Returns a packed RGB (3 bytes/px) copy; the source is untouched.
 */
function boxBlurRgb(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  r: number,
): Uint8ClampedArray {
  const n = w * h;
  const tmp = new Float32Array(n * 3);
  const out = new Uint8ClampedArray(n * 3);
  const norm = 1 / ((2 * r + 1) * (2 * r + 1));

  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let k = -r; k <= r; k++) {
      const p = (row + clampInt(k, 0, w - 1)) * 4;
      sr += rgba[p];
      sg += rgba[p + 1];
      sb += rgba[p + 2];
    }
    let o = row * 3;
    tmp[o] = sr;
    tmp[o + 1] = sg;
    tmp[o + 2] = sb;
    for (let x = 1; x < w; x++) {
      const add = (row + clampInt(x + r, 0, w - 1)) * 4;
      const sub = (row + clampInt(x - r - 1, 0, w - 1)) * 4;
      sr += rgba[add] - rgba[sub];
      sg += rgba[add + 1] - rgba[sub + 1];
      sb += rgba[add + 2] - rgba[sub + 2];
      o = (row + x) * 3;
      tmp[o] = sr;
      tmp[o + 1] = sg;
      tmp[o + 2] = sb;
    }
  }

  for (let x = 0; x < w; x++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let k = -r; k <= r; k++) {
      const o = (clampInt(k, 0, h - 1) * w + x) * 3;
      sr += tmp[o];
      sg += tmp[o + 1];
      sb += tmp[o + 2];
    }
    let o = x * 3;
    out[o] = sr * norm;
    out[o + 1] = sg * norm;
    out[o + 2] = sb * norm;
    for (let y = 1; y < h; y++) {
      const add = (clampInt(y + r, 0, h - 1) * w + x) * 3;
      const sub = (clampInt(y - r - 1, 0, h - 1) * w + x) * 3;
      sr += tmp[add] - tmp[sub];
      sg += tmp[add + 1] - tmp[sub + 1];
      sb += tmp[add + 2] - tmp[sub + 2];
      o = (y * w + x) * 3;
      out[o] = sr * norm;
      out[o + 1] = sg * norm;
      out[o + 2] = sb * norm;
    }
  }

  return out;
}

export function unionBbox(a: Bbox | null, b: Bbox | null): Bbox | null {
  if (!a) return b ? { ...b } : null;
  if (!b) return { ...a };
  return {
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1),
  };
}

/**
 * Colour utilities.
 *
 * Everything that touches pixels works in *linear* light, because that is the
 * only space where "this surface reflects 40% of the light hitting it" is a
 * multiplication. Recolouring a wall is exactly that operation: keep the
 * illumination, swap the reflectance.
 */

export type RGB = [number, number, number];

/* ------------------------------------------------------------------ hex */

export function hexToRgb(hex: string): RGB {
  let h = hex.trim().replace(/^#/, "");
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = Number.parseInt(h, 16);
  if (!Number.isFinite(n) || h.length !== 6) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function isValidHex(hex: string): boolean {
  return /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex.trim());
}

export function normalizeHex(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex(r, g, b);
}

/* -------------------------------------------------------- transfer curve */

/** sRGB encoded (0..1) -> linear light (0..1). */
export function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/** Linear light (0..1) -> sRGB encoded (0..1). */
export function linearToSrgb(c: number): number {
  if (c <= 0) return 0;
  if (c >= 1) return 1;
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/** 256-entry table: 8-bit sRGB -> linear float. */
export const SRGB8_TO_LINEAR: Float32Array = (() => {
  const t = new Float32Array(256);
  for (let i = 0; i < 256; i++) t[i] = srgbToLinear(i / 255);
  return t;
})();

/**
 * 4096-entry table: linear float (0..1) -> 8-bit sRGB.
 * Replaces a pow() per channel per pixel in the compositing loop.
 */
export const LINEAR_TO_SRGB8: Uint8Array = (() => {
  const N = 4096;
  const t = new Uint8Array(N);
  for (let i = 0; i < N; i++) t[i] = Math.round(linearToSrgb(i / (N - 1)) * 255);
  return t;
})();

export function encode(linear: number): number {
  const i = linear <= 0 ? 0 : linear >= 1 ? 4095 : (linear * 4095) | 0;
  return LINEAR_TO_SRGB8[i];
}

export function hexToLinearRgb(hex: string): RGB {
  const [r, g, b] = hexToRgb(hex);
  return [
    SRGB8_TO_LINEAR[r],
    SRGB8_TO_LINEAR[g],
    SRGB8_TO_LINEAR[b],
  ];
}

/* ------------------------------------------------------------ luminance */

/** Relative luminance of a *linear* rgb triple (Rec.709 weights). */
export function linearLuminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Perceived lightness of a hex colour, 0..1. Used for contrast decisions. */
export function hexLightness(hex: string): number {
  const [r, g, b] = hexToLinearRgb(hex);
  const y = linearLuminance(r, g, b);
  // CIE L* normalised to 0..1
  const l = y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
  return Math.max(0, Math.min(1, l / 100));
}

/** Ink colour that stays legible on top of `hex`. */
export function inkOn(hex: string): string {
  return hexLightness(hex) > 0.6 ? "#14110E" : "#F4F1EA";
}

/* ------------------------------------------------------------------ Lab */

const XN = 0.95047;
const YN = 1.0;
const ZN = 1.08883;

function fLab(t: number): number {
  return t > 0.008856451679 ? Math.cbrt(t) : 7.787037037 * t + 16 / 116;
}

/** 8-bit sRGB -> CIE L*a*b* (D65). Written into `out` to avoid allocation. */
export function srgbToLab(r: number, g: number, b: number, out: Float32Array, o = 0): void {
  const R = SRGB8_TO_LINEAR[r];
  const G = SRGB8_TO_LINEAR[g];
  const B = SRGB8_TO_LINEAR[b];

  const x = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / XN;
  const y = (R * 0.2126729 + G * 0.7151522 + B * 0.072175) / YN;
  const z = (R * 0.0193339 + G * 0.119192 + B * 0.9503041) / ZN;

  const fx = fLab(x);
  const fy = fLab(y);
  const fz = fLab(z);

  out[o] = 116 * fy - 16;
  out[o + 1] = 500 * (fx - fy);
  out[o + 2] = 200 * (fy - fz);
}

/* ------------------------------------------------------------------ HSL */

export function hexToHsl(hex: string): [number, number, number] {
  const [r8, g8, b8] = hexToRgb(hex);
  const r = r8 / 255;
  const g = g8 / 255;
  const b = b8 / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

export function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360 / 360;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  if (s === 0) {
    const v = Math.round(l * 255);
    return rgbToHex(v, v, v);
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return rgbToHex(hue(h + 1 / 3) * 255, hue(h) * 255, hue(h - 1 / 3) * 255);
}

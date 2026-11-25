// Color math for the token build and synthesis: hex parsing, WCAG 2.x contrast, OKLCH and the nearest accessible
// variant of a color. Zero dependencies. Ported from callsign-brand-forge's lib/color.mjs.

export function parseHex(hex) {
  let x = String(hex).trim().replace(/^#/, '');
  if (x.length === 3 || x.length === 4) x = x.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(x)) throw new Error(`Not a hex color: ${hex}`);
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
}
export const isHex = (v) => typeof v === 'string' && /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v.trim());
/** #rgb, #rrggbb or #rrggbbaa to uppercase #RRGGBB (alpha dropped). */
export const normHex = (hex) => '#' + parseHex(hex).map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('').toUpperCase();

export const toHex = (rgb) => '#' + rgb.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLin = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
export const linear = (hex) => parseHex(hex).map(toLin);
export const fromLinear = (lin) => toHex(lin.map(fromLin));
export function luminance(hex) {
  const [r, g, b] = linear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// Alpha is ignored: semantic color roles are opaque by contract; translucent layers come from state opacities.
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return Math.round(((x + 0.05) / (y + 0.05)) * 100) / 100;
}
export const grade = (r) => (r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA Large' : 'Fail');

// '#RRGGBB' or '#RRGGBBAA' -> Dart 'Color(0xAARRGGBB)'.
export function dartColor(hex) {
  const x = String(hex).trim().replace(/^#/, '').toUpperCase();
  if (!/^[0-9A-F]{6}([0-9A-F]{2})?$/.test(x)) throw new Error(`Not a #RRGGBB or #RRGGBBAA color: ${hex}`);
  return `Color(0x${x.length === 8 ? x.slice(6) : 'FF'}${x.slice(0, 6)})`;
}

// ---- OKLCH (synthesis: nearest accessible variant, near-duplicate colors)
export function linToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export function oklabToLin([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
export const oklab = (hex) => linToOklab(linear(hex));
export function oklch(hex) {
  const [L, a, b] = oklab(hex);
  return [L, Math.hypot(a, b), ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360];
}
const inGamut = (lin) => lin.every((c) => c >= -1e-4 && c <= 1 + 1e-4);
// OKLCH -> hex, reducing chroma until the color fits sRGB.
export function fromOklch(L, C, h) {
  const rad = (h * Math.PI) / 180;
  for (let c = C; c >= 0; c -= 0.002) {
    const lin = oklabToLin([L, c * Math.cos(rad), c * Math.sin(rad)]);
    if (inGamut(lin)) return fromLinear(lin.map((x) => Math.min(1, Math.max(0, x))));
  }
  return fromLinear(oklabToLin([L, 0, 0]).map((x) => Math.min(1, Math.max(0, x))));
}
// Perceptual distance: Euclidean OKLab distance x100 (roughly comparable to CIE ΔE).
export const deltaE = (a, b) => {
  const [p, q] = [oklab(a), oklab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 100;
};

// The nearest color of the same hue and chroma (OKLCH lightness moved) that reaches `min` against `bg`.
export function nearestPassing(hex, bg, min = 4.5) {
  if (contrast(hex, bg) >= min) return { hex: normHex(hex), ratio: contrast(hex, bg), deltaE: 0, direction: 'none' };
  const [L, C, h] = oklch(hex);
  let best = null;
  for (const dir of [-1, 1]) {
    for (let l = L; l >= 0 && l <= 1; l += dir * 0.005) {
      const cand = fromOklch(l, C, h);
      const r = contrast(cand, bg);
      if (r >= min) {
        const d = deltaE(hex, cand);
        if (!best || d < best.deltaE) best = { hex: cand, ratio: r, deltaE: Math.round(d * 10) / 10, direction: dir < 0 ? 'darker' : 'lighter' };
        break;
      }
    }
  }
  return best;
}
// Best of black/white (or the given candidates) as text on a background.
export function bestOn(bg, candidates = ['#000000', '#FFFFFF']) {
  return candidates.map((c) => ({ hex: c, ratio: contrast(c, bg) })).sort((a, b) => b.ratio - a.ratio)[0];
}

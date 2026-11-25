// Color math for the token build: hex parsing and WCAG 2.x contrast. Zero dependencies.
// Ported from callsign-brand-forge's lib/color.mjs (parsing, normalizing and contrast; the collectors use normHex).

export function parseHex(hex) {
  let x = String(hex).trim().replace(/^#/, '');
  if (x.length === 3 || x.length === 4) x = x.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(x)) throw new Error(`Not a hex color: ${hex}`);
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16) / 255);
}
export const isHex = (v) => typeof v === 'string' && /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v.trim());
/** #rgb, #rrggbb or #rrggbbaa to uppercase #RRGGBB (alpha dropped). */
export const normHex = (hex) => '#' + parseHex(hex).map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('').toUpperCase();

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function luminance(hex) {
  const [r, g, b] = parseHex(hex).map(toLin);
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

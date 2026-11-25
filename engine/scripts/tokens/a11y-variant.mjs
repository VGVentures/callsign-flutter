// Find the nearest accessible variant of a color (same hue/chroma, OKLCH lightness moved).
// Used by synthesis when an as-built color fails, so the fix is principled and logged rather than guessed.
// Usage: node scripts/tokens/a11y-variant.mjs <hex> [--on <bgHex>] [--min 4.5] [--json]
//        node scripts/tokens/a11y-variant.mjs <hex> --text-on   (best text color to put ON this background)
import { pathToFileURL } from 'node:url';
import { nearestPassing, bestOn, contrast, normHex } from '../lib/color.mjs';

export function variantReport(hex, { on = '#FFFFFF', min = 4.5 } = {}) {
  const asBuilt = contrast(hex, on);
  const v = nearestPassing(hex, on, min);
  return { input: normHex(hex), on: normHex(on), min, asBuilt, variant: v };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const val = (f, d) => (a.includes(f) ? a[a.indexOf(f) + 1] : d);
  const hex = a[0];
  if (!hex) { console.error('Usage: a11y-variant.mjs <hex> [--on <bg>] [--min 4.5] [--json] [--text-on]'); process.exit(2); }
  if (a.includes('--text-on')) {
    const b = bestOn(hex);
    console.log(a.includes('--json') ? JSON.stringify(b) : `${b.hex} on ${normHex(hex)} = ${b.ratio}:1`);
  } else {
    const r = variantReport(hex, { on: val('--on', '#FFFFFF'), min: Number(val('--min', 4.5)) });
    if (a.includes('--json')) console.log(JSON.stringify(r));
    else if (!r.variant) console.log(`${r.input} on ${r.on}: ${r.asBuilt}:1, no lightness reaches ${r.min}:1`);
    else console.log(`${r.input} on ${r.on}: ${r.asBuilt}:1 -> ${r.variant.hex} (${r.variant.ratio}:1, ${r.variant.direction}, ΔE ${r.variant.deltaE})`);
  }
}

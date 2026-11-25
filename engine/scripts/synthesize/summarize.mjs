// Compact view of research/evidence.json for token synthesis, so the agent never reads the whole file.
// Every kind present is listed; kinds outside the baseline are printed after it, marked (discovered).
// Component candidates are only counted here: node scripts/components/summarize.mjs reads them for Phase 3.
// Ported from callsign-brand-forge (one brand per repo, D06; `size` and `component` join the baseline).
// Usage: node scripts/synthesize/summarize.mjs [--root <repo>] [--top 12] [--include-noise]
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const KNOWN = ['color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'radius', 'shadow', 'spacing', 'size', 'border-width', 'opacity', 'motion-duration', 'motion-easing', 'logo', 'icon', 'motif', 'rule', 'voice'];

export function summarize(ev, { top = 12, includeNoise = false } = {}) {
  const lines = [`sources: ${(ev.sources ?? []).map((s) => `${s.id}=${s.status}`).join(', ')}`];
  const all = ev.candidates ?? [];
  const list = all.filter((c) => includeNoise || !c.noise);
  const kinds = [...KNOWN, ...[...new Set(list.map((c) => c.kind))].filter((k) => !KNOWN.includes(k) && k !== 'component').sort()];
  for (const kind of kinds) {
    const rows = list.filter((c) => c.kind === kind).sort((x, y) => (y.count ?? 0) - (x.count ?? 0)).slice(0, kind === 'color' ? top : 8);
    if (!rows.length) continue;
    lines.push(`${kind}:${KNOWN.includes(kind) ? '' : ' (discovered)'}`);
    for (const c of rows) {
      const v = typeof c.value === 'object' ? JSON.stringify(c.value) : String(c.value);
      lines.push(`  ${c.id}  ${v.slice(0, 60).padEnd(14)} ×${String(c.count ?? 1).padEnd(4)} conf ${c.confidence ?? '-'}  ${(c.role ?? '').slice(0, 70)}`);
    }
  }
  const comps = list.filter((c) => c.kind === 'component');
  if (comps.length) {
    const types = [...new Set(comps.map((c) => c.value?.type))].sort();
    lines.push(`component: ${comps.length} variant(s) of ${types.length} type(s): ${types.join(', ')}  (node scripts/components/summarize.mjs)`);
  }
  const noise = all.filter((c) => c.noise).length;
  if (noise && !includeNoise) lines.push(`(${noise} noise candidates hidden; --include-noise to show)`);
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const val = (f, d) => (a.includes(f) ? a[a.indexOf(f) + 1] : d);
  const root = resolve(val('--root', join(dirname(fileURLToPath(import.meta.url)), '..', '..')));
  const ev = JSON.parse(await readFile(join(root, 'research', 'evidence.json'), 'utf8'));
  console.log(summarize(ev, { top: Number(val('--top', 12)), includeNoise: a.includes('--include-noise') }));
}

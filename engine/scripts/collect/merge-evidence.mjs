// Merge every research/**/candidates.json partial into research/evidence.json.
// - Same kind + normalized value + brand merge: counts add, sources union, roles union.
// - A value seen for every brand becomes brand "*" (shared) unless it's a logo/image.
// - Confidence comes from the strongest source type (precedence) and how often the value was seen.
// - Sources listed in brand.config.json that produced no partial are recorded as status "failed" with a reason,
//   so the Phase 1 gate can see what's missing.
// - Ids are stable: kind plus a hash of kind, value and brand. Merging again keeps every id; an id that does change
//   (an old sequential id, or a value that became shared) is recorded in research/evidence-redirects.json.
// Usage: node scripts/collect/merge-evidence.mjs [--root <repo>]
import { readdir, readFile, writeFile, access } from 'node:fs/promises';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isHex, normHex } from '../lib/color.mjs';
import { validate, checkEvidence } from '../lib/schema.mjs';
import { evidenceId, loadRedirects } from '../lib/evidence.mjs';

const PRECEDENCE = { user: 1, 'brand-doc': 0.95, 'asset-package': 0.9, figma: 0.9, 'computed-style': 0.75, 'authored-css': 0.7, 'web-search': 0.6, vision: 0.5 };
const norm = (kind, v) => (kind === 'color' && isHex(v) ? normHex(v) : typeof v === 'string' ? v.trim() : v);

async function* partials(dir) {
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* partials(p);
    else if (e.name === 'candidates.json') yield p;
  }
}

export async function mergeEvidence(root) {
  const cfg = JSON.parse(await readFile(join(root, 'brand.config.json'), 'utf8'));
  const brands = cfg.brands.map((b) => b.id);
  const sources = new Map();
  const merged = new Map();
  for await (const f of partials(join(root, 'research'))) {
    const part = JSON.parse(await readFile(f, 'utf8'));
    const s = part.source;
    if (s?.id) sources.set(s.id, { id: s.id, type: s.type, brand: s.brand, ...(s.ref ? { ref: s.ref } : {}), ...(s.adapter ? { adapter: s.adapter } : {}), status: s.status ?? 'ok', ...(s.reason ? { reason: s.reason } : {}) });
    for (const c of part.candidates ?? []) {
      const value = norm(c.kind, c.value);
      // A component is keyed by its own id (<type>-<hash of its default look>, D20), not its whole value: crop paths
      // name the source folder and would give the same variant a new id on every collection (P-21). The first
      // source's value is kept; later sources add to the count and the source list.
      const idValue = c.kind === 'component' && value?.id ? value.id : value;
      const key = `${c.kind}|${JSON.stringify(idValue)}|${c.brand ?? '*'}`;
      const m = merged.get(key) ?? { kind: c.kind, value, idValue, brand: c.brand ?? '*', roles: new Set(), count: 0, noise: null, best: 0, sources: [], global: false };
      m.count += c.count ?? 1;
      if (c.role) m.roles.add(c.role);
      if (c.noise) m.noise = c.noise;
      if (c.global) m.global = true;
      m.best = Math.max(m.best, PRECEDENCE[c.sourceType ?? s?.type] ?? 0.5);
      for (const src of c.sources ?? []) if (m.sources.length < 8) m.sources.push(src);
      merged.set(key, m);
    }
  }
  // Shared values: present for every brand (multi-brand only).
  if (brands.length > 1) {
    const byVal = new Map();
    for (const m of merged.values()) if (!['logo', 'image', 'icon'].includes(m.kind) && m.brand !== '*') {
      const k = `${m.kind}|${JSON.stringify(m.value)}`;
      (byVal.get(k) ?? byVal.set(k, []).get(k)).push(m);
    }
    for (const [k, list] of byVal) if (new Set(list.map((m) => m.brand)).size === brands.length) {
      const shared = { ...list[0], brand: '*', roles: new Set(list.flatMap((m) => [...m.roles])), count: list.reduce((s, m) => s + m.count, 0), sources: list.flatMap((m) => m.sources).slice(0, 8), best: Math.max(...list.map((m) => m.best)) };
      for (const m of list) merged.delete(`${m.kind}|${JSON.stringify(m.value)}|${m.brand}`);
      merged.set(`${k}|*`, shared);
    }
  }
  // Configured sources with no partial. Every website gets two collectors: web.mjs (tokens) and components.mjs.
  for (const b of cfg.brands) {
    const host = (u) => new URL(u).host.replace(/^www\./, '');
    const expect = [...(b.urls ?? []).flatMap((u) => [{ id: `${b.id}:web:${host(u)}`, type: 'computed-style', ref: u }, { id: `${b.id}:components:${host(u)}`, type: 'computed-style', ref: u }]),
      ...(b.figma ?? []).map((u, i) => ({ id: `${b.id}:figma:${i}`, type: 'figma', ref: u })),
      ...(b.docs ?? []).map((d, i) => ({ id: `${b.id}:doc:${i}`, type: 'brand-doc', ref: d })),
      ...(b.assets ?? []).map((d, i) => ({ id: `${b.id}:assets:${i}`, type: 'asset-package', ref: d })),
      ...(b.apps ?? []).map((a, i) => ({ id: `${b.id}:app:${a.platform}:${i}`, type: a.platform === 'web-app' ? 'computed-style' : 'vision', ref: a.url ?? a.screenshotsDir ?? a.platform }))];
    for (const e of expect) {
      // Same id, or the same brand, collector (second id segment) and ref: a components partial never stands in
      // for a missing web partial of the same URL.
      const hit = [...sources.values()].some((s) => s.id === e.id || (s.brand === b.id && s.id.split(':')[1] === e.id.split(':')[1] && s.ref && e.ref && s.ref.replace(/\/$/, '') === e.ref.replace(/\/$/, '')));
      if (!hit) sources.set(e.id, { id: e.id, type: e.type, brand: b.id, ref: e.ref, status: 'failed', reason: 'no evidence collected for this source' });
    }
  }
  const maxCount = Math.max(1, ...[...merged.values()].map((m) => m.count));
  const candidates = [...merged.values()]
    .sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : b.count - a.count))
    .map((m) => ({
      id: evidenceId(m.kind, m.idValue ?? m.value, m.brand),
      kind: m.kind, value: m.value, brand: m.brand,
      ...(m.roles.size ? { role: [...m.roles].slice(0, 6).join(', ') } : {}),
      count: m.count,
      ...(m.noise ? { noise: m.noise } : {}),
      confidence: Math.round(Math.min(1, m.best * (0.6 + 0.4 * Math.log1p(m.count) / Math.log1p(maxCount)) + (m.global ? 0.1 : 0)) * 100) / 100,
      sources: m.sources.length ? m.sources : [{ source: 'unknown' }],
    }));
  const evidence = { version: 1, collectedAt: new Date().toISOString(), sources: [...sources.values()], candidates };
  const schema = JSON.parse(await readFile(join(root, 'schema', 'evidence.schema.json'), 'utf8'));
  const errs = validate(schema, evidence);
  if (!errs.length) errs.push(...checkEvidence(evidence, schema));
  if (errs.length) throw new Error('evidence.json invalid:\n  ' + errs.slice(0, 20).join('\n  '));
  // Redirects: any id in the previous evidence.json that is gone now points at the candidate with the same kind and
  // value (same brand first, then shared, then any brand). Older redirects are kept and re-pointed the same way.
  const prev = JSON.parse(await readFile(join(root, 'research', 'evidence.json'), 'utf8').catch(() => '{"candidates":[]}'));
  const now = new Set(candidates.map((c) => c.id));
  const find = (o) => {
    const same = candidates.filter((c) => c.kind === o.kind && JSON.stringify(c.value) === JSON.stringify(norm(o.kind, o.value)));
    return (same.find((c) => c.brand === (o.brand ?? '*')) ?? same.find((c) => c.brand === '*') ?? same[0])?.id;
  };
  const redirects = await loadRedirects(root);
  for (const o of prev.candidates ?? []) if (o.id && !now.has(o.id)) { const to = find(o); if (to) redirects[o.id] = to; }
  for (const k of Object.keys(redirects)) if (now.has(k)) delete redirects[k];
  if (Object.keys(redirects).length) await writeFile(join(root, 'research', 'evidence-redirects.json'), JSON.stringify({ $comment: 'Old evidence id → current id. Written by merge-evidence.mjs; citations resolve through it.', redirects }, null, 2) + '\n');
  await writeFile(join(root, 'research', 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  return evidence;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const root = resolve(a.includes('--root') ? a[a.indexOf('--root') + 1] : join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  try {
    const ev = await mergeEvidence(root);
    const st = ev.sources.reduce((o, s) => ((o[s.status] = (o[s.status] ?? 0) + 1), o), {});
    console.log(`evidence: ${ev.candidates.length} candidates from ${ev.sources.length} sources (${Object.entries(st).map(([k, v]) => `${v} ${k}`).join(', ')})`);
    for (const s of ev.sources.filter((s) => s.status === 'failed')) console.log(`  failed: ${s.id} (${s.reason ?? ''})`);
  } catch (e) { console.error(e.message); process.exit(1); }
}

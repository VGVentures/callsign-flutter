// Build the component review (Phase 3 checkpoint) from components/components.json, tokens/tokens.json and
// research/evidence.json. Output: .forge/components-review.json = { meta, components, gaps, uploads }.
// Seed the review Artifact's db with it: meta/run, components/<id>, gaps/<id> (skills/flutter-components).
//
// Every component doc carries its spec as rows the page can render and edit:
//   rows: [{ scope, key, ref }]  scope is the spec path of the token map: "tokens", "variants.<v>.tokens",
//                                "variants.<v>.states.<state>", "sizes.<s>.tokens"; key is "<part>.<property>".
// and the evidence it cites, with each crop's repo path (crop) and an empty cropUrl the skill fills after uploading
// the file as an asset. meta.tokens resolves every semantic token per theme, so the page can draw a preview of each
// variant and state, and offer only tokens of the right group when the reviewer changes a row (meta.properties).
// The reviewer writes: decision (accept | changes | reject), note, and edits ({ "<scope>|<key>": "<ref or none>" })
// on components; note and request (true: look for evidence or build it anyway) on gaps.
// Usage: node scripts/components/review.mjs [--root <repo>]
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadTokens, makeResolver, leaves, themeIds } from '../lib/tokens.mjs';
import { COMPONENT_PROPERTIES } from '../lib/schema.mjs';
import { loadRedirects, resolveId } from '../lib/evidence.mjs';
import { brandFonts } from '../synthesize/findings.mjs';

const exists = (p) => access(p).then(() => true, () => false);
const pascal = (s) => String(s).split(/[-_]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const rowsOf = (map, scope) => Object.entries(map ?? {}).map(([key, ref]) => ({ scope, key, ref }));

export function specRows(c) {
  return [
    ...rowsOf(c.tokens, 'tokens'),
    ...Object.entries(c.variants ?? {}).flatMap(([v, x]) => [...rowsOf(x.tokens, `variants.${v}.tokens`), ...Object.entries(x.states ?? {}).flatMap(([st, m]) => rowsOf(m, `variants.${v}.states.${st}`))]),
    ...Object.entries(c.sizes ?? {}).flatMap(([s, x]) => rowsOf(x.tokens, `sizes.${s}.tokens`)),
  ];
}

export async function buildComponentReview(root) {
  const T = await loadTokens(root);
  const spec = JSON.parse(await readFile(join(root, 'components', 'components.json'), 'utf8'));
  const ev = JSON.parse(await readFile(join(root, 'research', 'evidence.json'), 'utf8').catch(() => '{"candidates":[]}'));
  const cfg = JSON.parse(await readFile(join(root, 'brand.config.json'), 'utf8').catch(() => '{}'));
  const redirects = await loadRedirects(root);
  const byId = Object.fromEntries((ev.candidates ?? []).map((c) => [c.id, c]));
  const at = (id) => byId[resolveId(id, redirects)];
  const res = makeResolver(T);
  const themes = themeIds(T);
  const uploads = new Set();

  // Every semantic token, resolved per theme.
  const tokens = {};
  for (const [parts, leaf] of leaves(T.semantic ?? {}, ['semantic'])) {
    const ref = `{${parts.join('.')}}`;
    const entry = { group: parts[1] };
    for (const th of themes) { try { entry[th] = res(ref, th); } catch { entry[th] = null; } }
    tokens[ref] = entry;
  }

  const evidenceDoc = async (id) => {
    const c = at(id);
    if (!c || c.kind !== 'component') return { id, missing: true };
    const v = c.value;
    const crop = async (p) => { if (!p) return null; const ok = await exists(join(root, p)); if (ok) uploads.add(p); return ok ? p : null; };
    return {
      id: c.id, type: v.type, hint: v.hint ?? '', text: v.text ?? v.label ?? '', count: c.count ?? 1, confidence: c.confidence ?? null, noise: c.noise ?? null,
      where: (c.sources ?? []).map((s) => s.where).filter(Boolean).slice(0, 3), viewports: v.viewports ?? [],
      crop: await crop(v.default?.crop), cropUrl: null, styles: v.default?.styles ?? {},
      states: await Promise.all(Object.entries(v.states ?? {}).map(async ([state, s]) => ({ state, how: s.how, changed: s.changed ?? {}, crop: await crop(s.crop), cropUrl: null }))),
      unchanged: v.unchanged ?? [], browserDefault: v.browserDefault ?? [],
    };
  };

  const brand = cfg.brands?.[0] ?? { id: spec.brand, name: spec.brand };
  const components = [];
  let order = 0;
  for (const [id, c] of Object.entries(spec.components ?? {})) {
    const cited = [...new Set([...(c.evidence ?? []), ...Object.values(c.variants ?? {}).flatMap((v) => v.evidence ?? []), ...Object.values(c.sizes ?? {}).flatMap((s) => s.evidence ?? [])])];
    components.push({
      id, order: order++, name: c.name, className: `${pascal(brand.id)}${c.name}`, type: c.type, tier: c.tier, status: c.status, description: c.description,
      anatomy: c.anatomy, states: c.states, foundation: c.foundation, semantics: c.semantics, api: c.api ?? [], behavior: c.behavior ?? [], rules: c.rules ?? [], translations: c.translations ?? [],
      variants: Object.entries(c.variants ?? {}).map(([v, x]) => ({ id: v, description: x.description, derived: !!x.derived, evidence: x.evidence ?? [] })),
      sizes: Object.entries(c.sizes ?? {}).map(([s, x]) => ({ id: s, description: x.description ?? '', evidence: x.evidence ?? [] })),
      defaults: c.defaults, rows: specRows(c),
      evidence: await Promise.all(cited.map(evidenceDoc)),
      decision: c.review?.decision && c.review.decision !== 'pending' ? c.review.decision : 'pending', note: c.review?.note ?? '', edits: {},
    });
  }
  const gaps = await Promise.all((spec.gaps ?? []).map(async (g, i) => ({ id: `gap-${g.type}`, order: i, type: g.type, why: g.why, rejected: !!g.rejected, evidence: await Promise.all((g.evidence ?? []).map(evidenceDoc)), note: '', request: false })));
  const meta = {
    title: `${brand.name}: component review`, brand: brand.name, themes, tokens, properties: COMPONENT_PROPERTIES, fonts: await brandFonts(root, T),
    subtitle: 'One card per proposed component: what the research saw on the left, the proposed spec and a preview drawn from the tokens on the right. Accept it, ask for changes, or reject it (it becomes a gap). Change any token from the list of tokens that fit. callsign-flutter builds only accepted components.',
    createdAt: new Date().toISOString(),
  };
  return { meta, components, gaps, uploads: [...uploads].sort() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const root = resolve(a.includes('--root') ? a[a.indexOf('--root') + 1] : join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  const out = await buildComponentReview(root);
  await mkdir(join(root, '.forge'), { recursive: true });
  await writeFile(join(root, '.forge', 'components-review.json'), JSON.stringify(out, null, 2) + '\n');
  console.log(`component review: ${out.components.length} component(s), ${out.gaps.length} gap(s), ${out.uploads.length} crop(s) to upload -> .forge/components-review.json`);
}

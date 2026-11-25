// Apply the requester's component review to components/components.json and record it in docs/build/decisions.md.
// Input: { components: [...], gaps: [...] } read back from the component review Artifact's db (save them to
// .forge/components-decisions.json). Rows may be plain objects or ArtifactData docs ({ id, data }).
// - edits ({ "<scope>|<key>": "<ref or none>" }) are applied whatever the decision, because the requester chose them.
//   An edit that fails checkComponents (unknown token, wrong group) is reverted and sent to rework.
// - accept: status accepted. changes: status changes, sent to rework with the note. reject: the spec moves to gaps
//   (rejected: true, with the note as why and its evidence ids). pending: stays proposed, logged with Confirm? yes.
// - A gap with request: true or a note goes to rework (find evidence, or build it anyway if the note says so).
// Usage: node scripts/components/apply-review.mjs <decisions.json> [--root <repo>] [--dry-run]
import { readFile, writeFile, appendFile, mkdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkComponents, validate } from '../lib/schema.mjs';

const flat = (rows) => (rows ?? []).map((d) => (d && d.data && typeof d.data === 'object' ? { id: d.id, ...d.data } : d));
const own = (o, k) => o != null && typeof o === 'object' && Object.hasOwn(o, k);
const NAME = /^[a-z][a-zA-Z0-9-]*$/;
const KEY = /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/;
const DECISIONS = ['pending', 'accept', 'changes', 'reject'];

// The token map an edit scope names, only if the spec already has it: tokens, variants.<v>.tokens,
// variants.<v>.states.<state> (a declared state; the map is created when missing), sizes.<s>.tokens.
function mapFor(c, scope) {
  const p = String(scope).split('.');
  if (!p.every((x) => NAME.test(x))) return null;
  if (p.length === 1 && p[0] === 'tokens') return (c.tokens ??= {});
  if (p.length === 3 && p[0] === 'variants' && p[2] === 'tokens' && own(c.variants, p[1])) return c.variants[p[1]].tokens;
  if (p.length === 4 && p[0] === 'variants' && p[2] === 'states' && own(c.variants, p[1]) && (c.states ?? []).includes(p[3])) return ((c.variants[p[1]].states ??= {})[p[3]] ??= {});
  if (p.length === 3 && p[0] === 'sizes' && p[2] === 'tokens' && own(c.sizes, p[1])) return c.sizes[p[1]].tokens;
  return null;
}

// schema: component.schema.json, to check each edit against the schema too (the CLI passes it).
export function applyComponentReview(spec, tokens, review, { stamp = new Date().toISOString().slice(0, 10), schema = null } = {}) {
  const comps = flat(review.components), gaps = flat(review.gaps);
  const changes = [], rework = [], accepted = [], rejected = [], pending = [], notes = [];
  for (const r of comps) {
    const c = own(spec.components, r.id) ? spec.components[r.id] : null;
    if (!c) { rework.push({ id: String(r.id), reason: 'not in components.json any more', note: r.note ?? '' }); continue; }
    const note = String(r.note ?? '').trim();
    let decision = r.decision ?? 'pending';
    if (!DECISIONS.includes(decision)) { rework.push({ id: r.id, reason: `unknown decision ${JSON.stringify(decision)}: treated as pending`, note }); decision = 'pending'; }
    if (decision === 'reject') {
      const evidence = [...new Set([...(c.evidence ?? []), ...Object.values(c.variants ?? {}).flatMap((v) => v.evidence ?? []), ...Object.values(c.sizes ?? {}).flatMap((x) => x.evidence ?? [])])];
      delete spec.components[r.id];
      spec.gaps = [...(spec.gaps ?? []).filter((g) => g.type !== c.type), { type: c.type, why: note || 'Rejected in the component review.', evidence, rejected: true }];
      rejected.push({ id: r.id, note });
      continue;
    }
    const edits = r.edits && typeof r.edits === 'object' && !Array.isArray(r.edits) ? r.edits : {};
    for (const [k, ref] of Object.entries(edits)) {
      const [scope, key, extra] = String(k).split('|');
      const map = extra === undefined && KEY.test(key ?? '') ? mapFor(c, scope) : null;
      if (!map) { rework.push({ id: r.id, reason: `edit ${k} refused: not a token row of this spec`, note: '' }); continue; }
      const from = own(map, key) ? map[key] : undefined;
      if (from === ref) continue;
      map[key] = ref;
      const errs = [...(schema ? validate(schema, spec) : []), ...checkComponents({ ...spec, components: { [r.id]: c } }, tokens).errors];
      if (errs.length) {
        if (from === undefined) delete map[key]; else map[key] = from;
        rework.push({ id: r.id, reason: `edit ${scope}.${key} -> ${ref} refused: ${errs[0]}`, note: '' });
        continue;
      }
      changes.push({ id: r.id, path: `${scope}.${key}`, from: from ?? '(unset)', to: ref });
    }
    // Drop state maps an edit created and then refused.
    for (const v of Object.values(c.variants ?? {})) { for (const [st, m] of Object.entries(v.states ?? {})) if (!Object.keys(m).length) delete v.states[st]; }
    if (decision === 'accept') { c.status = 'accepted'; accepted.push(r.id); if (note) notes.push({ id: r.id, note }); }
    else if (decision === 'changes') { c.status = 'changes'; rework.push({ id: r.id, reason: 'changes requested', note }); }
    else { pending.push(r.id); if (note) notes.push({ id: r.id, note }); }
    if (decision !== 'pending') c.review = { decision, ...(note ? { note } : {}), at: stamp };
  }
  for (const g of gaps) {
    const note = String(g.note ?? '').trim();
    if (g.request === true || note) rework.push({ id: String(g.id ?? `gap-${g.type}`), reason: g.request === true ? 'requester asked to look for evidence or build it' : 'note on a gap', note });
  }
  return { changes, rework, accepted, rejected, pending, notes };
}

export function decisionEntry(r, stamp = new Date().toISOString().slice(0, 10)) {
  return [`\n### Component review · ${stamp}`, '- **Phase:** specify components (component checkpoint)',
    `- **Decision:** ${r.accepted.length} accepted, ${r.rejected.length} rejected (now gaps), ${r.rework.length} sent back for rework, ${r.pending.length} left as proposed without review; ${r.changes.length} token edit(s).`,
    ...r.changes.map((c) => `  - \`${c.id}\` \`${c.path}\`: ${c.from} → ${c.to}`),
    ...r.rejected.map((x) => `  - rejected **${x.id}**${x.note ? `: ${x.note}` : ''}`),
    ...r.rework.map((x) => `  - rework **${x.id}**: ${x.reason}${x.note ? ` (${x.note})` : ''}`),
    ...r.notes.map((x) => `  - note on **${x.id}**: ${x.note}`),
    '- **Why:** requester review of the component evidence and specs.', '- **Cost to change:** low before M5 authoring, medium after (the widget is rebuilt).', `- **Confirm?** ${r.pending.length ? 'yes (some components were not reviewed)' : 'no (owner chose)'}`].join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const root = resolve(a.includes('--root') ? a[a.indexOf('--root') + 1] : join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  const file = a.find((x, i) => !x.startsWith('--') && a[i - 1] !== '--root');
  if (!file) { console.error('Usage: apply-review.mjs <decisions.json> [--root <repo>] [--dry-run]'); process.exit(2); }
  const raw = JSON.parse(await readFile(file, 'utf8'));
  if (!raw.components) { console.error('Expected { components: [...], gaps: [...] } read from the component review db.'); process.exit(2); }
  const specPath = join(root, 'components', 'components.json');
  const spec = JSON.parse(await readFile(specPath, 'utf8'));
  const tokens = JSON.parse(await readFile(join(root, 'tokens', 'tokens.json'), 'utf8'));
  const schema = JSON.parse(await readFile(join(root, 'schema', 'component.schema.json'), 'utf8'));
  const r = applyComponentReview(spec, tokens, raw, { schema });
  const errs = [...validate(schema, spec), ...checkComponents(spec, tokens).errors];
  if (errs.length) { console.error(`FAIL apply-review: the result would not validate; components.json not written\n  ${errs.slice(0, 10).join('\n  ')}`); process.exit(1); }
  console.log(`components: ${r.accepted.length} accepted, ${r.rejected.length} rejected, ${r.rework.length} rework, ${r.pending.length} pending, ${r.changes.length} edit(s)`);
  for (const c of r.changes) console.log(`  edit ${c.id} ${c.path}: ${c.from} -> ${c.to}`);
  for (const x of r.rejected) console.log(`  reject ${x.id}${x.note ? `: ${x.note}` : ''}`);
  for (const x of r.rework) console.log(`  rework ${x.id}: ${x.reason}${x.note ? ` (${x.note})` : ''}`);
  for (const x of r.notes) console.log(`  note ${x.id}: ${x.note}`);
  if (a.includes('--dry-run')) process.exit(0);
  await writeFile(specPath, JSON.stringify(spec, null, 2) + '\n');
  await mkdir(join(root, 'docs', 'build'), { recursive: true });
  await appendFile(join(root, 'docs', 'build', 'decisions.md'), decisionEntry(r));
}

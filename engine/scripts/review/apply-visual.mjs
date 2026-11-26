// Apply the visual review (Phase 5): read the reviewer's decisions back and act on them.
//   match   nothing to do;
//   fix     listed in .forge/visual-fixes.json ([{ id, className, note }]) for one fix round: the orchestrator gives
//           each family's builder its ids and notes (a spec problem is fixed in the spec first);
//   gap     an authored entry in docs/gaps.json (type component, priority medium, owner "design lead"), one per
//           component, updated in place on a second run. `npm run docs` keeps authored gaps.
// Input: { "components": [{ id, decision, note }] } as read from the review's db. It is untrusted: unknown ids and
// decisions are refused, notes are trimmed strings of at most 2000 characters. Returns a summary and a decisions.md
// entry. Usage: node scripts/review/apply-visual.mjs <decisions.json> [--root <repo>]
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validate, pascal } from '../lib/schema.mjs';

const exists = (p) => access(p).then(() => true, () => false);
const DECISIONS = new Set(['pending', 'match', 'fix', 'gap']);

export async function applyVisualReview(root, input) {
  const spec = JSON.parse(await readFile(join(root, 'components/components.json'), 'utf8'));
  const errors = [];
  const rows = Array.isArray(input?.components) ? input.components : (errors.push('input has no components array'), []);
  const out = { match: [], fix: [], gap: [], pending: [], refused: [] };
  const seen = new Set();
  for (const r of rows) {
    const id = typeof r?.id === 'string' ? r.id : null;
    if (!id || !Object.hasOwn(spec.components, id)) { out.refused.push(`${String(r?.id).slice(0, 60)}: not a component in components.json`); continue; }
    if (seen.has(id)) { out.refused.push(`${id}: listed twice; only the first decision counts`); continue; }
    if (!DECISIONS.has(r.decision)) { out.refused.push(`${id}: unknown decision ${JSON.stringify(String(r.decision).slice(0, 30))}`); continue; }
    const note = typeof r.note === 'string' ? r.note.trim().slice(0, 2000) : '';
    if ((r.decision === 'fix' || r.decision === 'gap') && !note) { out.refused.push(`${id}: "${r.decision}" needs a note saying what differs`); continue; }
    seen.add(id);
    out[r.decision].push({ id, className: `${pascal(spec.brand)}${spec.components[id].name}`, note, evidence: spec.components[id].evidence ?? [] });
  }
  await mkdir(join(root, '.forge'), { recursive: true });
  await writeFile(join(root, '.forge/visual-fixes.json'), JSON.stringify(out.fix.map(({ id, className, note }) => ({ id, className, note })), null, 2) + '\n');

  if (out.gap.length) {
    const gapsPath = join(root, 'docs/gaps.json');
    const doc = (await exists(gapsPath)) ? JSON.parse(await readFile(gapsPath, 'utf8')) : { version: 1, gaps: [] };
    let next = Math.max(0, ...doc.gaps.map((g) => Number(/^G-(\d+)$/.exec(g.id)?.[1] ?? 0))) + 1;
    for (const g of out.gap) {
      const title = `${g.className} differs from the evidence`;
      const entry = { title, type: 'component', priority: 'medium', owner: 'design lead', detail: `Visual review: ${g.note}`, ...(g.evidence.length ? { evidence: g.evidence } : {}), status: 'open' };
      const at = doc.gaps.find((x) => !x.key && x.title === title);
      if (at) Object.assign(at, entry);
      else doc.gaps.push({ id: `G-${String(next++).padStart(2, '0')}`, ...entry });
    }
    const schema = JSON.parse(await readFile(join(root, 'schema/gaps.schema.json'), 'utf8'));
    const errs = validate(schema, doc);
    if (errs.length) throw new Error('docs/gaps.json would not validate:\n  ' + errs.join('\n  '));
    await mkdir(dirname(gapsPath), { recursive: true });
    await writeFile(gapsPath, JSON.stringify(doc, null, 2) + '\n');
  }
  return { ...out, errors };
}

export function visualDecisionEntry(r, date = new Date().toISOString().slice(0, 10)) {
  const list = (a) => a.map((x) => `${x.className}${x.note ? ` (${x.note.replace(/\s+/g, ' ').slice(0, 160)})` : ''}`).join('; ') || 'none';
  return [
    `### Visual review (${date})`,
    `- **Decision:** matches: ${list(r.match)}. Fix: ${list(r.fix)}. Gaps: ${list(r.gap)}.${r.pending.length ? ` Not reviewed: ${list(r.pending)}.` : ''}`,
    '- **Alternatives:** fix every difference before publishing; accept every render as is.',
    '- **Why:** the requester compared each golden render with the research crops.',
    '- **Cost to change:** low (a fix round per component).',
    `- **Confirm?** ${r.pending.length ? 'yes' : 'no'}`,
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const file = a.find((x) => !x.startsWith('--') && a[a.indexOf(x) - 1] !== '--root');
  if (!file) { console.error('Usage: node scripts/review/apply-visual.mjs <decisions.json> [--root <repo>]'); process.exit(2); }
  const root = resolve(a.includes('--root') ? a[a.indexOf('--root') + 1] : join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  try {
    const r = await applyVisualReview(root, JSON.parse(await readFile(resolve(file), 'utf8')));
    console.log(`visual review: ${r.match.length} match, ${r.fix.length} to fix (.forge/visual-fixes.json), ${r.gap.length} gap(s) in docs/gaps.json, ${r.pending.length} not reviewed`);
    for (const x of r.refused) console.log(`  refused ${x}`);
    console.log('\n' + visualDecisionEntry(r));
  } catch (e) {
    console.error(`FAIL apply-visual: ${e.message}`);
    process.exit(1);
  }
}

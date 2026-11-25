// Apply the requester's findings review to tokens/tokens.json and record it in docs/build/decisions.md.
// Ported from callsign-brand-forge for app-UI tokens (D07, D24).
// Input: { sections: [...], items: [...] }, the two collections read back from the findings Artifact's db
// (save them to .forge/findings-decisions.json). Rows may be plain objects or ArtifactData docs ({ id, data }).
// - Item edits (value set and different from proposed) are applied whatever the section decision, because the
//   requester typed them. Semantic and theme values must stay references (checkTokens), so:
//     · the core token a role points at changes in place when nothing else references it;
//     · otherwise a new core token is added (core.color.reviewed.<role> for colors, a `reviewed-<role>` sibling for
//       other groups) and the role is pointed at it, so the other roles keep their value;
//     · a core token is edited in place.
//   Numbers are parsed (a trailing px or ms is dropped); easing takes four numbers. Type roles, shadows, rules,
//   logos and contrast checks can't be applied mechanically: they go to rework with the typed value.
// - Section "approve": the rest of the section is accepted as proposed. Item notes are recorded.
// - Section "changes": the section goes to rework, with the section note and every item note.
// - Section "pending": unedited items stay as proposed and are logged with `Confirm? yes`.
// - A section's chat with Claude on the page (chat: [{ who, text }]) is reported with its notes. It is something
//   to consider, never a decision: only decision, value and note fields decide.
// Usage: node scripts/synthesize/apply-findings.mjs <decisions.json> [--root <repo>] [--dry-run]
import { readFile, writeFile, appendFile, mkdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isHex } from '../lib/color.mjs';
import { getPath, isLeaf, REF } from '../lib/tokens.mjs';
import { validate, checkTokens } from '../lib/schema.mjs';

export const flat = (rows) => (rows ?? []).map((d) => (d && d.data && typeof d.data === 'object' ? { id: d.id, ...d.data } : d));
export const edited = (it) => it.value != null && String(it.value).trim() !== '' && String(it.value) !== String(it.proposed);

// Parse a typed value for the core leaf it replaces, by that leaf's own type and group (never the item's kind, which
// comes from the page). Returns { value } or { error }.
function parseFor(leafValue, raw, corePath) {
  const s = String(raw).trim();
  const group = corePath.split('.')[1];
  if (typeof leafValue === 'string' && isHex(leafValue)) {
    return /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(s) ? { value: s.toUpperCase() } : { error: `"${s}" is not a #RRGGBB color` };
  }
  if (typeof leafValue === 'number') {
    const n = Number(s.replace(/\s*(px|ms|pt)$/i, ''));
    if (!Number.isFinite(n) || n < 0) return { error: `"${s}" is not a number` };
    if (group === 'opacity' && n > 1) return { error: `"${s}" is not an opacity between 0 and 1 (write 50% as 0.5)` };
    if (corePath.startsWith('core.font.weight.') && !(Number.isInteger(n) && n >= 100 && n <= 900 && n % 100 === 0)) return { error: `"${s}" is not a font weight (100, 200 … 900)` };
    return { value: n };
  }
  if (Array.isArray(leafValue) && leafValue.every((x) => typeof x === 'number')) {
    const nums = s.replace(/^cubic-bezier\(|\)$/g, '').split(/[\s,]+/).filter(Boolean).map(Number);
    return nums.length === 4 && nums.every(Number.isFinite) && [nums[0], nums[2]].every((x) => x >= 0 && x <= 1) ? { value: nums } : { error: `"${s}" is not a curve: four numbers, the first and third from 0 to 1` };
  }
  if (typeof leafValue === 'string') return s && !/[{},;]/.test(s) ? { value: s } : { error: `"${s}" is not a plain name (one family name, no CSS fallback stack)` };
  return { error: 'this kind of value needs manual handling' };
}

// The tokens are still valid: the schema when given, and the reference rules.
const stillValid = (T, schema) => (schema ? validate(schema, T) : []).concat(checkTokens(T)).length === 0;

export function applyReview(T, review, { schema = null } = {}) {
  const sections = flat(review.sections), items = flat(review.items);
  const changes = [], rework = [], accepted = [], pending = [], notes = [], manual = [];
  const reviewed = new Set(); // role paths the requester set: no longer "derived" in the next review
  const refCount = (ref) => (JSON.stringify(T).match(new RegExp(`"\\{${ref.replace(/[.$]/g, '\\$&')}\\}"`, 'g')) ?? []).length;
  for (const it of items.filter(edited)) {
    if (!it.path || it.readonly || ['logo', 'rule', 'check', 'observed'].includes(it.kind) || it.path.startsWith('$extensions')) { manual.push({ ...it, reason: `${it.kind ?? 'item'} edit needs manual handling` }); continue; }
    const leaf = getPath(T, it.path);
    if (!isLeaf(leaf)) { manual.push({ ...it, reason: 'path not found' }); continue; }
    const m = typeof leaf.$value === 'string' && REF.exec(leaf.$value);
    if (!m) {
      // A core literal: edit it in place.
      if (!it.path.startsWith('core.')) { manual.push({ ...it, reason: 'only core tokens hold literals' }); continue; }
      const p = parseFor(leaf.$value, it.value, it.path);
      if (p.error) { manual.push({ ...it, reason: p.error }); continue; }
      const from = leaf.$value;
      leaf.$value = p.value;
      if (!stillValid(T, schema)) { leaf.$value = from; manual.push({ ...it, reason: 'the value would make tokens.json invalid' }); continue; }
      changes.push({ path: it.path, from, to: p.value });
      reviewed.add(it.path);
      continue;
    }
    // A role: follow it to the core leaf it ends at.
    let target = m[1], tleaf = getPath(T, target);
    while (isLeaf(tleaf) && typeof tleaf.$value === 'string' && REF.test(tleaf.$value)) { target = REF.exec(tleaf.$value)[1]; tleaf = getPath(T, target); }
    if (!isLeaf(tleaf) || !target.startsWith('core.')) { manual.push({ ...it, reason: 'reference does not end at a core token' }); continue; }
    const p = parseFor(tleaf.$value, it.value, target);
    if (p.error) { manual.push({ ...it, reason: p.error }); continue; }
    if (target === m[1] && refCount(target) === 1) {
      const from = tleaf.$value;
      tleaf.$value = p.value;
      if (!stillValid(T, schema)) { tleaf.$value = from; manual.push({ ...it, reason: 'the value would make tokens.json invalid' }); continue; }
      changes.push({ path: target, from, to: p.value, via: it.path });
      reviewed.add(it.path);
      continue;
    }
    // Shared core token: add a reviewed one and point this role at it.
    const tail = it.path.replace(/^theme\.dark\.semantic\.[^.]+\./, 'dark-').replace(/^semantic\.[^.]+\./, '').replace(/\./g, '-');
    const group = target.split('.').slice(0, 2).join('.'); // core.color, core.spacing...
    const newPath = group === 'core.color' ? `core.color.reviewed.${tail}` : `${group}.reviewed-${tail}`;
    const parentPath = newPath.split('.').slice(0, -1).join('.');
    const created = !getPath(T, parentPath) && group === 'core.color';
    const parent = created ? (T.core.color.reviewed = {}) : getPath(T, parentPath);
    if (!parent || typeof parent !== 'object') { manual.push({ ...it, reason: `no place for a new token at ${newPath}` }); continue; }
    const key = newPath.split('.').at(-1), fromRef = leaf.$value, prior = parent[key];
    parent[key] = { $value: p.value, $description: `Set in the findings review for ${it.path} (was {${target}}).` };
    leaf.$value = `{${newPath}}`;
    if (!stillValid(T, schema)) {
      leaf.$value = fromRef;
      if (prior === undefined) delete parent[key]; else parent[key] = prior;
      if (created) delete T.core.color.reviewed;
      manual.push({ ...it, reason: 'the value would make tokens.json invalid' });
      continue;
    }
    changes.push({ path: it.path, from: fromRef, to: `{${newPath}}`, added: { path: newPath, value: p.value } });
    reviewed.add(it.path);
  }
  if (reviewed.size) {
    const forge = (T.$extensions ??= {}).forge ??= {};
    forge.reviewed = [...new Set([...(forge.reviewed ?? []), ...reviewed])].sort();
  }
  const known = new Set(sections.map((s) => s.id));
  for (const s of [...sections, ...[...new Set(items.map((i) => i.section))].filter((id) => !known.has(id)).map((id) => ({ id, title: id, decision: 'pending' }))]) {
    const mine = items.filter((i) => i.section === s.id);
    const untouched = mine.filter((i) => !edited(i));
    const itemNotes = mine.filter((i) => String(i.note ?? '').trim()).map((i) => ({ path: i.path ?? i.id, label: i.label, note: i.note.trim() }));
    const mineManual = manual.filter((i) => i.section === s.id);
    const chat = (Array.isArray(s.chat) ? s.chat : []).filter((m) => String(m?.text ?? '').trim()).map((m) => ({ who: m.who === 'claude' ? 'Claude' : 'Reviewer', text: String(m.text).trim() }));
    if (s.decision === 'changes' || mineManual.length) {
      rework.push({ section: s.id, title: s.title ?? s.id, requested: s.decision === 'changes', note: String(s.note ?? '').trim(), items: itemNotes, chat, manual: mineManual.map((i) => ({ path: i.path ?? i.id, value: i.value, reason: i.reason })) });
    }
    if (s.decision === 'approve') { accepted.push(...untouched.map((i) => ({ ...i, section: s.id }))); if (s.note?.trim() || itemNotes.length || chat.length) notes.push({ section: s.id, title: s.title ?? s.id, note: String(s.note ?? '').trim(), items: itemNotes, chat }); }
    else if (s.decision !== 'changes') { pending.push(...untouched.map((i) => ({ ...i, section: s.id }))); if ((chat.length || itemNotes.length) && !mineManual.length) notes.push({ section: s.id, title: s.title ?? s.id, note: '', items: itemNotes, chat }); }
  }
  return { changes, rework, accepted, pending, notes };
}

const fmt = (v) => (typeof v === 'object' ? JSON.stringify(v) : String(v));
export function decisionEntry({ changes, rework, accepted, pending, notes }, stamp = new Date().toISOString().slice(0, 10)) {
  const chatLines = (chat) => ((chat ?? []).length ? ['    - discussed on the review page (to consider, not a decision):', ...chat.map((m) => `      - ${m.who}: ${m.text.replace(/\s+/g, ' ').slice(0, 600)}`)] : []);
  return [`\n### Findings review · ${stamp}`, '- **Phase:** synthesize (findings checkpoint)',
    `- **Decision:** ${changes.length} value(s) changed by the requester, ${accepted.length} accepted as proposed, ${rework.length} section(s) sent back for rework, ${pending.length} left as proposed without review.`,
    ...changes.map((c) => `  - \`${c.path}\`: ${fmt(c.from)} → ${fmt(c.to)}${c.added ? ` (new \`${c.added.path}\` = ${fmt(c.added.value)})` : ''}`),
    ...rework.flatMap((r) => [`  - rework **${r.title}**${r.note ? `: ${r.note}` : ''}`, ...r.items.map((i) => `    - \`${i.path}\`: ${i.note}`), ...chatLines(r.chat), ...r.manual.map((i) => `    - \`${i.path}\` → ${i.value} (${i.reason})`)]),
    ...notes.flatMap((n) => [`  - note on **${n.title}**${n.note ? `: ${n.note}` : ''}`, ...n.items.map((i) => `    - \`${i.path}\`: ${i.note}`), ...chatLines(n.chat)]),
    '- **Why:** requester review of the evidence.', '- **Cost to change:** low (edit tokens.json, run npm run tokens).', `- **Confirm?** ${pending.length ? 'yes (some sections were not reviewed)' : 'no (owner chose)'}`].join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const root = resolve(a.includes('--root') ? a[a.indexOf('--root') + 1] : join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  const file = a.find((x, i) => !x.startsWith('--') && a[i - 1] !== '--root');
  if (!file) { console.error('Usage: apply-findings.mjs <decisions.json> [--root <repo>] [--dry-run]'); process.exit(2); }
  const raw = JSON.parse(await readFile(file, 'utf8'));
  if (!raw.sections || !raw.items) { console.error('Expected { sections: [...], items: [...] } read from the findings db.'); process.exit(2); }
  const tokPath = join(root, 'tokens', 'tokens.json');
  const T = JSON.parse(await readFile(tokPath, 'utf8'));
  const schema = JSON.parse(await readFile(join(root, 'schema', 'tokens.schema.json'), 'utf8'));
  const r = applyReview(T, raw, { schema });
  const errs = [...validate(schema, T), ...checkTokens(T)];
  if (errs.length) { console.error(`FAIL apply-findings: the result would not validate; tokens.json not written\n  ${errs.slice(0, 10).join('\n  ')}`); process.exit(1); }
  console.log(`findings: ${r.changes.length} change(s), ${r.accepted.length} accepted, ${r.rework.length} section(s) need rework, ${r.pending.length} pending`);
  for (const c of r.changes) console.log(`  change ${c.path}: ${fmt(c.from)} -> ${fmt(c.to)}${c.via ? ` (via ${c.via})` : ''}`);
  for (const x of r.rework) {
    console.log(`  rework ${x.title}${x.requested ? ' (changes requested)' : ''}${x.note ? `: ${x.note}` : ''}`);
    for (const i of x.items) console.log(`    note ${i.path}: ${i.note}`);
    for (const m of x.chat ?? []) console.log(`    chat ${m.who}: ${m.text}`);
    for (const i of x.manual) console.log(`    edit ${i.path} -> ${i.value} (${i.reason})`);
  }
  for (const n of r.notes) { if (n.note) console.log(`  note ${n.title}: ${n.note}`); for (const i of n.items) console.log(`  note ${i.path}: ${i.note}`); for (const m of n.chat ?? []) console.log(`  chat ${n.title} · ${m.who}: ${m.text}`); }
  if (a.includes('--dry-run')) process.exit(0);
  await writeFile(tokPath, JSON.stringify(T, null, 2) + '\n');
  await mkdir(join(root, 'docs', 'build'), { recursive: true });
  await appendFile(join(root, 'docs', 'build', 'decisions.md'), decisionEntry(r));
}

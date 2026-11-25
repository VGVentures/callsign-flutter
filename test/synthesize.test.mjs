// M4 gate, tokens half: the synthesis port. Findings sections and items from both fixtures' tokens (app roles,
// the dark theme, failing contrast pairs, derived values, discovery), applying a review back to tokens.json without
// breaking the "semantic holds references only" rule, summarize, and the accessible-variant helper.
import assert from 'node:assert/strict';
import { mkdir, readFile, rm, writeFile, cp } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './lib/research-root.mjs';
import { buildFindings, humanLabel } from '../engine/scripts/synthesize/findings.mjs';
import { applyReview, decisionEntry } from '../engine/scripts/synthesize/apply-findings.mjs';
import { summarize } from '../engine/scripts/synthesize/summarize.mjs';
import { variantReport } from '../engine/scripts/tokens/a11y-variant.mjs';
import { validate, checkTokens } from '../engine/scripts/lib/schema.mjs';
import { contrast } from '../engine/scripts/lib/color.mjs';

let n = 0;
const test = async (name, fn) => { try { await fn(); n++; } catch (e) { throw new Error(`${name}: ${e.message}`, { cause: e }); } };
const json = async (p) => JSON.parse(await readFile(join(ROOT, p), 'utf8'));
const SCHEMA = await json('engine/schema/tokens.schema.json');

/** A synthesis root: tokens/tokens.json, brand.config.json, and research/evidence.json when given. */
async function root(name, { tokens, config = 'fixtures/fernhill/brand.config.json', evidence = null }) {
  const dir = join(ROOT, 'out/test', `synth-${name}`);
  await rm(dir, { recursive: true, force: true });
  await mkdir(join(dir, 'tokens'), { recursive: true });
  await writeFile(join(dir, 'tokens/tokens.json'), JSON.stringify(tokens, null, 2));
  await cp(join(ROOT, config), join(dir, 'brand.config.json'));
  if (evidence) { await mkdir(join(dir, 'research'), { recursive: true }); await writeFile(join(dir, 'research/evidence.json'), JSON.stringify(evidence)); }
  return dir;
}

const fern = await json('fixtures/fernhill/tokens.json');
const quay = await json('fixtures/north-quay/tokens.json');

for (const [name, T, cfg] of [['fernhill', fern, 'fixtures/fernhill/brand.config.json'], ['north-quay', quay, 'fixtures/north-quay/brand.config.json']]) {
  const f = await buildFindings(await root(name, { tokens: T, config: cfg }));
  await test(`${name}: sections ordered, pending, none empty; item ids unique; every item in a section`, () => {
    assert.ok(f.sections.length >= 5);
    assert.ok(f.sections.every((s, i) => s.order === i && s.decision === 'pending' && s.count > 0));
    assert.equal(new Set(f.items.map((i) => i.id)).size, f.items.length);
    assert.ok(f.items.every((i) => f.sections.some((s) => s.id === i.section)));
  });
  await test(`${name}: app roles land in their sections`, () => {
    const sec = (p) => f.items.find((i) => i.path === p)?.section;
    assert.equal(sec('semantic.color.focus-ring'), 'colors');
    assert.equal(sec('semantic.type.body.md'), 'typography');
    assert.equal(sec('semantic.state.hover'), 'states');
    assert.equal(sec('semantic.radius.control'), 'shape');
    assert.equal(sec('semantic.elevation.overlay'), 'shape');
    assert.equal(sec('semantic.spacing.inset-md'), 'spacing');
    assert.equal(sec('semantic.motion.easing'), 'motion');
    assert.ok(f.items.filter((i) => i.kind === 'color').every((i) => i.section === 'colors'));
  });
  await test(`${name}: values come resolved, with samples the page can draw`, () => {
    const it = (p) => f.items.find((i) => i.path === p);
    assert.match(it('semantic.color.primary').proposed, /^#[0-9A-F]{6}$/);
    assert.equal(it('semantic.type.body.md').sample, 'type-role');
    assert.ok(it('semantic.type.body.md').readonly);
    assert.match(it('semantic.type.body.md').css, /font-size:\d+px/);
    assert.equal(it('semantic.motion.easing').sample, 'easing');
    assert.match(it('semantic.motion.easing').css, /^cubic-bezier\(/);
    assert.equal(it('semantic.radius.control').sample, 'radius');
  });
  await test(`${name}: meta names the brand and its themes`, () => {
    assert.equal(f.meta.themes.length, T.theme?.dark ? 2 : 1);
    assert.match(f.meta.title, /findings review$/);
    assert.ok(f.meta.fonts.length >= 1 && f.meta.fonts.every((x) => ['files', 'google', 'none'].includes(x.source)));
  });
}

const ff = await buildFindings(await root('fernhill-again', { tokens: fern }));
await test('fernhill: dark overrides are reviewed next to their light role, marked derived', () => {
  const i = ff.items.findIndex((x) => x.path === 'semantic.color.primary');
  assert.equal(ff.items[i + 1].path, 'theme.dark.semantic.color.primary');
  assert.ok(ff.items[i + 1].derived && ff.items[i + 1].confidence < 0.6 && /Derived/.test(ff.items[i + 1].why));
  assert.equal(humanLabel('theme.dark.semantic.color.primary'), 'Primary (dark)');
});
await test('fernhill: the failing dark focus ring (P-07) is a contrast check; passing pairs are not listed', () => {
  const checks = ff.items.filter((i) => i.section === 'contrast');
  assert.deepEqual(checks.map((c) => c.path), ['contrast.dark.focus-ring.surface']);
  assert.ok(checks[0].kind === 'check' && checks[0].readonly && /2\.7:1, needs 3:1/.test(checks[0].proposed));
});
await test('north-quay: light-only tokens make no dark items and no contrast section', async () => {
  const q = await buildFindings(await root('quay-again', { tokens: quay, config: 'fixtures/north-quay/brand.config.json' }));
  assert.ok(!q.items.some((i) => i.path.startsWith('theme.')));
  assert.ok(!q.sections.some((s) => s.id === 'contrast'));
});

await test('discovery: an extra token group, a custom rule section, a regrouped section, and uncited evidence', async () => {
  const T = structuredClone(fern);
  T.semantic['z-index'] = { overlay: { $value: '{core.spacing.7}' } };
  T.$extensions.rules.haptics = { onPress: 'light impact' };
  T.$extensions.rules.custom = [{ id: 'grain', rule: 'Photos carry a light film grain', section: 'imagery' }];
  T.$extensions.forge.evidence = { 'semantic.color.primary': ['color-aaaa1111'] };
  const ev = { candidates: [
    { id: 'color-aaaa1111', kind: 'color', value: '#8F4516', brand: 'fernhill', count: 9, confidence: 0.9, role: 'button-bg', sources: [{ source: 's', where: '/ .btn' }] },
    { id: 'color-bbbb2222', kind: 'color', value: '#8E4416', brand: 'fernhill', count: 3, confidence: 0.6, role: 'link', sources: [{ source: 's' }] },
    { id: 'keyframes-cccc3333', kind: 'keyframes', value: 'fade-up', brand: 'fernhill', count: 4, sources: [{ source: 's' }] },
    { id: 'component-dddd4444', kind: 'component', value: { id: 'button-1', type: 'button', default: { styles: {} }, states: {} }, brand: 'fernhill', count: 2, sources: [{ source: 's' }] },
  ] };
  const dir = await root('discovery', { tokens: T, evidence: ev });
  let f = await buildFindings(dir);
  const sec = (id) => f.sections.find((s) => s.id === id);
  const primary = f.items.find((i) => i.path === 'semantic.color.primary');
  assert.ok(primary.evidence.length === 1 && primary.confidence === 0.9, 'cited evidence raises confidence');
  assert.ok(primary.alternatives.some((a) => a.value === '#8E4416'), 'near colors are offered as alternatives');
  assert.ok(sec('z-index')?.auto, 'an unknown semantic group becomes its own section');
  assert.ok(sec('imagery')?.auto && f.items.some((i) => i.section === 'imagery'), 'a custom rule opens its section');
  assert.ok(f.items.some((i) => i.path === '$extensions.rules.haptics.onPress' && i.section === 'rules'));
  const observed = f.items.filter((i) => i.section === 'observed');
  assert.ok(observed.some((i) => i.proposed === 'fade-up') && !observed.some((i) => /component/.test(i.id)), 'uncited kinds listed; components have their own review');
  assert.equal(f.sections.at(-1).id, 'observed');
  T.$extensions.forge.review = { sections: [{ id: 'layers', title: 'Layers', paths: ['semantic.z-index', 'semantic.elevation'] }] };
  await writeFile(join(dir, 'tokens/tokens.json'), JSON.stringify(T));
  f = await buildFindings(dir);
  assert.equal(f.sections[0].id, 'layers');
  assert.ok(f.items.filter((i) => i.section === 'layers').length >= 3 && !f.sections.some((s) => s.id === 'z-index'));
});

await test('apply: edits change tokens and keep every role a reference; rules, type roles and bad values go to rework', () => {
  const T = structuredClone(fern);
  const set = {
    'semantic.color.primary': '#8a4012', // ember.700 is used only by primary: edited in place
    'semantic.color.focus-ring': '#7FB3DD', // sky.600 is shared with info: a new reviewed core token
    'theme.dark.semantic.color.primary': '#F0A070', // ember.400 is also in a neverTextOn rule: new token
    'semantic.spacing.gap-md': '14px',
    'semantic.motion.easing': 'cubic-bezier(0.3, 0, 0, 1)',
    'core.radius.sm': '6',
    'semantic.type.body.md': 'bigger please',
    'core.radius.lg': 'wide',
    'contrast.dark.focus-ring.surface': 'fix it',
  };
  const items = ff.items.map((i) => ({ ...i, value: set[i.path] ?? null, note: i.path === 'core.font.size.16' ? 'feels small' : '' }));
  const sections = ff.sections.map((s) => ({ id: s.id, data: { ...s, decision: s.id === 'colors' ? 'approve' : s.id === 'typography' ? 'changes' : 'pending', note: s.id === 'typography' ? 'Headings too heavy' : '' } }));
  const r = applyReview(T, { sections, items });
  assert.equal(T.core.color.ember['700'].$value, '#8A4012');
  assert.equal(T.semantic.color['focus-ring'].$value, '{core.color.reviewed.focus-ring}');
  assert.equal(T.core.color.sky['600'].$value, '#2F6690', 'info keeps its color');
  assert.equal(T.theme.dark.semantic.color.primary.$value, '{core.color.reviewed.dark-primary}');
  assert.equal(T.core.spacing['3'].$value, 14);
  assert.deepEqual(T.core.motion.easing.standard.$value, [0.3, 0, 0, 1]);
  assert.equal(T.core.radius.sm.$value, 6);
  assert.deepEqual([...validate(SCHEMA, T), ...checkTokens(T)], [], 'tokens stay valid');
  const manual = r.rework.flatMap((x) => x.manual.map((m) => m.path));
  assert.ok(['semantic.type.body.md', 'core.radius.lg', 'contrast.dark.focus-ring.surface'].every((p) => manual.includes(p)), manual.join(', '));
  assert.ok(r.rework.some((x) => x.section === 'typography' && x.requested && x.note === 'Headings too heavy' && x.items.some((i) => i.note === 'feels small')));
  assert.ok(r.accepted.length > 0 && r.accepted.every((i) => i.section === 'colors'));
  assert.ok(r.pending.length > 0 && r.pending.every((i) => !['colors', 'typography'].includes(i.section)));
  const entry = decisionEntry(r, '2026-11-25');
  assert.match(entry, /### Findings review · 2026-11-25/);
  assert.match(entry, /Confirm\?\*\* yes/);
});
await test('apply: values that would break tokens.json are refused, whatever the page says (verifier round 1)', () => {
  const T = structuredClone(fern);
  const set = {
    'semantic.state.pressed': '50', // percent, not 0..1
    'core.font.family.body': '{semantic.color.primary}', // a ref typed into a name
    'core.font.weight.bold': '750',
    'core.font.family.display': 'Lora, serif',
    'semantic.motion.easing': '2, 0, 0, 1',
  };
  const items = ff.items.map((i) => ({ ...i, value: set[i.path] ?? null }));
  // The page's kind is ignored: a "color" typed into a spacing step is still a number field.
  const spacing = items.find((i) => i.path === 'core.spacing.2');
  if (spacing) { spacing.kind = 'color'; spacing.value = '#FFFFFF'; }
  const r = applyReview(T, { sections: ff.sections, items }, { schema: SCHEMA });
  assert.deepEqual(r.changes, []);
  const reasons = Object.fromEntries(r.rework.flatMap((x) => x.manual.map((m) => [m.path, m.reason])));
  assert.match(reasons['semantic.state.pressed'], /opacity between 0 and 1/);
  assert.match(reasons['core.font.family.body'], /not a plain name/);
  assert.match(reasons['core.font.weight.bold'], /font weight/);
  assert.match(reasons['core.spacing.2'], /not a number/);
  assert.match(reasons['core.font.family.display'], /no CSS fallback stack/);
  assert.match(reasons['semantic.motion.easing'], /not a curve/);
  assert.deepEqual([...validate(SCHEMA, T), ...checkTokens(T)], []);
  assert.deepEqual(T, fern, 'nothing changed');
});
await test('apply: a value the requester set is no longer shown as derived in the next review', async () => {
  const T = structuredClone(fern);
  const items = ff.items.map((i) => ({ ...i, value: i.path === 'theme.dark.semantic.color.error' ? '#F2B0A8' : null }));
  const r = applyReview(T, { sections: ff.sections, items }, { schema: SCHEMA });
  assert.equal(r.changes.length, 1);
  assert.deepEqual(T.$extensions.forge.reviewed, ['theme.dark.semantic.color.error']);
  assert.deepEqual([...validate(SCHEMA, T), ...checkTokens(T)], []);
  const again = await buildFindings(await root('reviewed', { tokens: T }));
  const it = (p) => again.items.find((i) => i.path === p);
  assert.ok(!it('theme.dark.semantic.color.error').derived && it('theme.dark.semantic.color.primary').derived);
});
await test('apply: chat is reported with notes and decides nothing', () => {
  const sections = ff.sections.map((s) => ({ ...s, decision: 'pending', chat: s.id === 'spacing' ? [{ who: 'reviewer', text: 'Why 12?' }, { who: 'claude', text: 'Seen on 4 pages.' }, { who: 'reviewer', text: ' ' }] : undefined }));
  const r = applyReview(structuredClone(fern), { sections, items: ff.items });
  assert.equal(r.notes.find((x) => x.section === 'spacing')?.chat.length, 2);
  assert.equal(r.rework.length, 0);
  assert.equal(r.changes.length, 0);
});

await test('summarize: baseline kinds, discovered kinds, components counted, noise hidden', () => {
  const ev = { sources: [{ id: 'fernhill:web:x', status: 'ok' }], candidates: [
    { id: 'color-1', kind: 'color', value: '#8F4516', count: 9, role: 'button-bg' },
    { id: 'color-2', kind: 'color', value: '#123456', count: 2, noise: 'plugin css' },
    { id: 'keyframes-1', kind: 'keyframes', value: 'spin', count: 2 },
    { id: 'component-1', kind: 'component', value: { type: 'button' }, count: 3 },
    { id: 'component-2', kind: 'component', value: { type: 'card' }, count: 1 },
  ] };
  const s = summarize(ev);
  assert.match(s, /color:\n {2}color-1/);
  assert.doesNotMatch(s, /#123456/);
  assert.match(s, /keyframes: \(discovered\)/);
  assert.match(s, /component: 2 variant\(s\) of 2 type\(s\): button, card/);
  assert.match(s, /1 noise candidates hidden/);
});

await test('a11y-variant: the nearest passing variant keeps the hue and passes', () => {
  const r = variantReport('#E9965A', { on: '#FFFFFF' });
  assert.ok(r.asBuilt < 4.5 && r.variant && r.variant.direction === 'darker');
  assert.ok(contrast(r.variant.hex, '#FFFFFF') >= 4.5);
});

console.log(`synthesize: ${n} ok`);

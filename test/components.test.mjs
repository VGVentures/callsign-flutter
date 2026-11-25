// M3 gate: the component collector, run against test/challenge-site, finds button, input and card candidates (and the
// rest of the core set the site has) with their states, crops each state, skips look-alikes, and its partial merges
// into evidence that validates. Also: helper units, and a bot challenge stops the collector too.
import { readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { serve } from './lib/serve.mjs';
import { ROOT, researchRoot } from './lib/research-root.mjs';
import { collectComponents, normalizeColors, diffStyles, classOverlap, variantTokens } from '../engine/scripts/collect/components.mjs';
import { collectWeb } from '../engine/scripts/collect/web.mjs';
import { mergeEvidence } from '../engine/scripts/collect/merge-evidence.mjs';
import { validate, checkEvidence } from '../engine/scripts/lib/schema.mjs';

const expected = JSON.parse(await readFile(join(ROOT, 'test/challenge-site.expected.json'), 'utf8'));
const schema = JSON.parse(await readFile(join(ROOT, 'engine/schema/evidence.schema.json'), 'utf8'));
let n = 0;
const test = async (name, fn) => { try { await fn(); n++; } catch (e) { throw new Error(`${name}: ${e.message}`, { cause: e }); } };

await test('units: colors normalize to hex with alpha, diffs, class overlap', () => {
  assert.equal(normalizeColors('rgb(143, 69, 22)'), '#8F4516');
  assert.equal(normalizeColors('rgba(47, 102, 144, 0.25)'), '#2F669040');
  assert.equal(normalizeColors('rgba(0, 0, 0, 0)'), 'transparent');
  assert.equal(normalizeColors('rgb(1, 2, 3) 0px 1px 2px 0px, rgba(4, 5, 6, 0.5) 0px 2px 8px 0px'), '#010203 0px 1px 2px 0px, #04050680 0px 2px 8px 0px');
  assert.deepEqual(diffStyles({ a: '1', b: '2' }, { a: '1', b: '3', c: '4' }), { b: '3', c: '4' });
  assert.deepEqual(diffStyles({ outlineStyle: 'solid' }, {}), { outlineStyle: 'none' });
  assert.deepEqual(variantTokens(['btn', 'btn-primary', 'is-disabled', 'active']), ['btn', 'btn-primary']);
  assert.equal(classOverlap(['btn', 'btn-secondary'], ['btn', 'btn-secondary', 'is-disabled']), 1);
  assert.equal(classOverlap([], []), 1);
  assert.ok(classOverlap(['btn', 'btn-primary'], ['btn', 'btn-secondary']) < 0.5);
});

const site = await serve(join(ROOT, 'test/challenge-site'));
let OUT, summary, ev;
try {
  OUT = await researchRoot('collect-components', { urls: [site.url] });
  summary = await collectComponents({ brand: 'fernhill', url: site.url, pages: 6, root: OUT, log: () => {} });
  // Both collectors for the URL, as the web reference says, so the merge expects no missing partials.
  await collectWeb({ brand: 'fernhill', url: site.url, pages: 3, root: OUT, log: () => {} });
  ev = await mergeEvidence(OUT);
} finally { site.close(); }
const comps = summary.components;
const label = (c) => `${c.type} ${c.where[0]}`;
const find = (v) => comps.find((c) => c.type === v.type && c.where.some((w) => w.endsWith(' ' + v.where) && (!v.page || w.startsWith(v.page + ' '))));

await test('source ok, every page collected at both viewports', () => {
  assert.equal(summary.source.status, 'ok', JSON.stringify(summary.source));
  assert.deepEqual(summary.pages.filter((p) => p.error), []);
  for (const w of [1440, 390]) for (const p of ['/', '/shop/', '/profile/']) assert.ok(summary.pages.some((x) => x.viewport === w && new URL(x.url).pathname === p), `${p} at ${w}`);
});

await test('a page with a strict style CSP is still collected', () => {
  for (const w of [1440, 390]) assert.ok(summary.pages.some((p) => p.viewport === w && new URL(p.url).pathname === '/profile/' && !p.error && p.candidates > 0), `/profile/ at ${w}`);
});

await test('a card holding a disabled button and a custom checkbox is a plain card with a crop', () => {
  const card = find({ type: 'card', where: 'div.card' });
  assert.ok(!card.onlyIn && !card.states.disabled && !card.states.selected, JSON.stringify(Object.keys(card.states)));
  assert.match(card.where[0], /^\/ div\.card/);
  assert.ok(card.default.crop, 'default crop');
});

await test('gate: button, input and card candidates are found with their states', () => {
  for (const type of ['button', 'text-field', 'card']) {
    const withStates = comps.filter((c) => c.type === type && Object.keys(c.states).length);
    assert.ok(withStates.length, `${type}: a variant with states`);
  }
});

for (const v of expected.variants) {
  await test(`variant ${v.type} ${v.where}`, async () => {
    const c = find(v);
    assert.ok(c, `not found; got:\n  ${comps.map(label).join('\n  ')}`);
    if (v.hint) assert.equal(c.hint, v.hint, 'hint');
    if (v.why) assert.match(c.why, new RegExp(v.why), 'why');
    if (v.minCount) assert.ok(c.count >= v.minCount, `count ${c.count} >= ${v.minCount}`);
    if (v.viewports) assert.deepEqual(c.viewports, v.viewports, 'viewports');
    if (v.opened) assert.equal(c.opened, true, 'closed dialog opened to read it');
    if (v.native) assert.equal(c.native, true, 'native control');
    assert.deepEqual(Object.keys(c.states).sort(), Object.keys(v.states ?? {}).sort(), `exactly these states (unchanged: ${c.unchanged.join(', ')}; browser default: ${(c.browserDefault ?? []).join(', ')})`);
    assert.deepEqual([...(c.browserDefault ?? [])].sort(), [...(v.browserDefault ?? [])].sort(), 'states drawn only by the browser');
    for (const s of c.browserDefault ?? []) assert.ok(c.unchanged.includes(s), `browser-default ${s} is listed as unchanged`);
    for (const [state, how] of Object.entries(v.states ?? {})) {
      const s = c.states[state];
      assert.ok(s, `state ${state} missing (states: ${Object.keys(c.states).join(', ') || 'none'}; unchanged: ${c.unchanged.join(', ')})`);
      assert.equal(s.how[0], how, `${state} read by ${s.how}`);
      assert.ok(s.crop, `${state} has a crop`);
      await access(join(OUT, s.crop));
      assert.ok(v.native || Object.keys(s.changed).length, `${state} records what changed`);
    }
    for (const [state, props] of Object.entries(v.changed ?? {})) for (const p of props) assert.ok(p in c.states[state].changed, `${state} changes ${p}: ${JSON.stringify(c.states[state].changed)}`);
    for (const part of v.anatomy ?? []) assert.ok(c.anatomy.includes(part), `anatomy has ${part}: ${c.anatomy}`);
    assert.ok(c.default.crop, 'default crop');
    const png = await readFile(join(OUT, c.default.crop));
    assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG', 'crop is a PNG');
  });
}

await test('a state crop differs from the default crop', async () => {
  const b = find(expected.variants[0]);
  const [d, h] = await Promise.all([readFile(join(OUT, b.default.crop)), readFile(join(OUT, b.states.hover.crop))]);
  assert.ok(!d.equals(h));
});

await test('look-alikes are not candidates', () => {
  for (const a of expected.absent) {
    const hit = comps.find((c) => c.classes.includes(a.classes));
    assert.ok(!hit, `${a.classes} (${a.why}) was collected as ${hit && label(hit)}`);
  }
});

await test('focus is not forced on things that cannot take focus', () => {
  for (const type of expected.unfocusable) for (const c of comps.filter((x) => x.type === type)) assert.ok(!c.states.focus, `${label(c)} has a forced focus state`);
});

await test('a state never seen and not forceable is listed as unchanged', () => {
  const div = find({ type: 'button', where: 'div.action' });
  assert.ok(div.unchanged.includes('disabled'), 'a div button has no disabled style');
});

await test('evidence: component candidates merge, validate and cite their crops', () => {
  assert.deepEqual(validate(schema, ev), []);
  assert.deepEqual(checkEvidence(ev, schema), []);
  assert.ok(ev.sources.every((s) => s.status === 'ok'), JSON.stringify(ev.sources));
  const cc = ev.candidates.filter((c) => c.kind === 'component');
  assert.equal(cc.length, comps.length, 'one component candidate per variant');
  assert.ok(cc.every((c) => c.sources[0].screenshot === c.value.default.crop), 'first source cites the default crop');
  const spacing = ev.candidates.filter((c) => c.kind === 'spacing' && /button padding-x/.test(c.role ?? ''));
  assert.ok(spacing.some((c) => c.value === '20px'), 'button padding read as spacing evidence');
  assert.ok(ev.candidates.some((c) => c.kind === 'size' && c.value === '44px' && /button height/.test(c.role)), 'button height read as size evidence');
});

await test('checkEvidence rejects a malformed component value', () => {
  const bad = structuredClone(ev);
  const c = bad.candidates.find((x) => x.kind === 'component');
  c.value.states.hover = { how: 'guessed', changed: {} };
  c.value.default.crop = '/abs/path.png';
  const errs = checkEvidence(bad, schema);
  assert.ok(errs.some((e) => /how: must be one of/.test(e)), errs.join('\n'));
  assert.ok(errs.some((e) => /repo-relative/.test(e)), errs.join('\n'));
});

const site2 = await serve(join(ROOT, 'test/challenge-site'));
try {
  await test('a state drawn by an inline style attribute is the site\'s own, not a browser default', async () => {
    const r = await collectComponents({ brand: 'fernhill', url: site2.url, paths: '/inline/', viewports: [1440], root: join(OUT, 'inline'), log: () => {} });
    const pay = r.components.find((c) => c.classes.includes('pay'));
    assert.ok(pay?.states.disabled, JSON.stringify(pay));
    assert.equal(pay.states.disabled.how, 'observed');
    assert.ok(!(pay.browserDefault ?? []).includes('disabled'));
  });
} finally { site2.close(); }

const wall = await serve(join(ROOT, 'test/bot-wall-site'));
try {
  await test('a bot challenge stops the component collector too', async () => {
    const r = await collectComponents({ brand: 'fernhill', url: wall.url, root: OUT, log: () => {} });
    assert.equal(r.source.status, 'failed');
    assert.match(r.source.reason, /bot challenge/);
    assert.equal(r.components.length, 0);
  });
} finally { wall.close(); }

console.log(`components.test: ${n} ok (${comps.length} variants: ${[...new Set(comps.map((c) => c.type))].join(', ')})`);

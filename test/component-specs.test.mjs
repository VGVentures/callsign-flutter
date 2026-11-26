// M4 gate, components half: fixture specs validate and contain only token refs; the schema and checkComponents
// catch every kind of bad spec; component evidence ids are stable across collections; the summary matches styles to
// tokens; the review data and applying a review back to components.json.
import assert from 'node:assert/strict';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT } from './lib/research-root.mjs';
import { fixtures } from './lib/fixtures.mjs';
import { validate, checkComponents, COMPONENT_PROPERTIES } from '../engine/scripts/lib/schema.mjs';
import { mergeEvidence } from '../engine/scripts/collect/merge-evidence.mjs';
import { evidenceId } from '../engine/scripts/lib/evidence.mjs';
import { summarizeComponents, formatSummary, matchStyle, tokenIndex, CORE_TYPES } from '../engine/scripts/components/summarize.mjs';
import { buildComponentReview, specRows } from '../engine/scripts/components/review.mjs';
import { applyComponentReview, decisionEntry } from '../engine/scripts/components/apply-review.mjs';

let n = 0;
const test = async (name, fn) => { try { await fn(); n++; } catch (e) { throw new Error(`${name}: ${e.message}`, { cause: e }); } };
const json = async (p) => JSON.parse(await readFile(join(ROOT, p), 'utf8'));
const has = (errs, re) => assert.ok(errs.some((e) => re.test(e)), `expected an error matching ${re}, got:\n  ${errs.join('\n  ')}`);
const SCHEMA = await json('engine/schema/component.schema.json');
const fernT = await json('fixtures/fernhill/tokens.json');
const fernSpec = await json('fixtures/fernhill/components.json');
const fernEv = await json('fixtures/fernhill/evidence.json');

// ---- the gate: every fixture's specs validate, cite evidence that exists, and hold only token refs

for (const f of (await fixtures()).filter((x) => x.components)) {
  const spec = JSON.parse(await readFile(f.components, 'utf8'));
  const tokens = JSON.parse(await readFile(f.tokens, 'utf8'));
  const evPath = join(ROOT, 'fixtures', f.name, 'evidence.json');
  const evidence = await readFile(evPath, 'utf8').then(JSON.parse, () => null);
  await test(`${f.name}: specs validate against the schema and tokens, citations resolve`, () => {
    assert.deepEqual(validate(SCHEMA, spec), []);
    const { errors, warnings } = checkComponents(spec, tokens, { evidence });
    assert.deepEqual([...errors, ...warnings], []);
  });
  await test(`${f.name}: specs contain only token refs (no literal design values anywhere)`, () => {
    const values = [];
    for (const c of Object.values(spec.components)) values.push(...specRows(c).map((r) => r.ref));
    assert.ok(values.every((v) => v === 'none' || /^\{semantic\.[a-z0-9-]+(\.[a-z0-9-]+)+\}$/.test(v)), values.filter((v) => v !== 'none' && !v.startsWith('{semantic.')).join(', '));
    // No numbers at all, and no hex, px or Color( in any value that isn't prose.
    const walk = (o, path) => {
      if (typeof o === 'number') assert.fail(`${path} is a number`);
      if (typeof o === 'string' && !/(description|what|behavior|rules|translations|notes|why|label)/.test(path)) assert.doesNotMatch(o, /#[0-9a-f]{6}|\d+px|Color\(/i, path);
      if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, `${path}.${k}`);
    };
    walk(spec, f.name);
  });
  await test(`${f.name}: every core type (D03) is a spec or a gap`, () => {
    const covered = new Set([...Object.values(spec.components).map((c) => c.type), ...spec.gaps.map((g) => g.type)]);
    assert.deepEqual(CORE_TYPES.filter((t) => !covered.has(t)), []);
  });
}

await test('fernhill: the three M1 reference components are specified, with their variants and sizes', () => {
  const c = fernSpec.components;
  assert.deepEqual(Object.keys(c), ['button', 'text-field', 'card']);
  assert.deepEqual(Object.keys(c.button.variants), ['primary', 'secondary', 'outline', 'ghost', 'destructive']);
  assert.deepEqual(Object.keys(c.button.sizes), ['small', 'medium']);
  assert.deepEqual(Object.keys(c.card.variants), ['elevated', 'filled', 'outlined']);
  assert.ok(c.button.variants.destructive.derived && c.card.variants.filled.derived, 'variants without evidence are flagged derived');
});

// ---- the schema and checkComponents reject bad specs

await test('schema: literals, core refs, missing evidence and unknown tiers fail', async () => {
  const errs = validate(SCHEMA, await json('test/fixtures/invalid/components.json'));
  has(errs, /components\.button\.tokens\.container\.background: must match/);
  has(errs, /components\.button\.tokens\.container\.radius: must match/);
  has(errs, /components\.button\.evidence: must have >= 1 items/);
  has(errs, /components\.Bad_Id\.tier: must be one of atom, molecule/);
});

await test('checkComponents: unresolved refs, wrong groups, unknown parts and properties, undeclared states, bad defaults', () => {
  const spec = structuredClone(fernSpec);
  const b = spec.components.button;
  b.tokens['container.gap'] = '{semantic.spacing.nowhere}';
  b.tokens['container.padding'] = '{semantic.color.primary}';
  b.tokens['container.wobble'] = '{semantic.spacing.gap-sm}';
  b.tokens['halo.background'] = '{semantic.color.primary}';
  b.tokens['container.duration'] = '{semantic.motion.easing}';
  b.variants.primary.states = { selected: { 'container.background': '{semantic.color.secondary}' } };
  b.defaults = { variant: 'huge', size: 'giant' };
  b.states = ['hover', 'pressed'];
  b.foundation.stateLayer = 'glow.foreground';
  spec.components.Bad_Id = structuredClone(fernSpec.components.card);
  spec.brand = 'someone-else';
  const { errors } = checkComponents(spec, fernT);
  has(errors, /brand: "someone-else" is not the tokens brand/);
  has(errors, /button\.tokens\.container\.gap: \{semantic\.spacing\.nowhere\} does not resolve/);
  has(errors, /button\.tokens\.container\.padding: padding takes a semantic\.spacing token/);
  has(errors, /button\.tokens\.container\.wobble: unknown property "wobble"/);
  has(errors, /button\.tokens\.halo\.background: part "halo" is not in the anatomy/);
  has(errors, /button\.tokens\.container\.duration: duration needs a duration/);
  has(errors, /button\.variants\.primary\.states\.selected: "selected" is not in the component's states/);
  has(errors, /button\.defaults\.variant: "huge" is not a variant/);
  has(errors, /button\.defaults\.size: "giant" is not a size/);
  has(errors, /button\.foundation\.focus: a focus ring needs "focus" in states/);
  has(errors, /button\.foundation\.disabled: "dim" needs "disabled" in states/);
  has(errors, /button\.foundation\.stateLayer: part "glow"/);
  has(errors, /components\.Bad_Id: id must be kebab-case/);
});

await test('checkComponents: a citation that is not in the evidence is a warning, and redirects are followed', () => {
  const spec = structuredClone(fernSpec);
  spec.components.card.evidence.push('component-00000000', 'component-old');
  const { errors, warnings } = checkComponents(spec, fernT, { evidence: fernEv, redirects: { 'component-old': 'component-590c3bdc' } });
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, ['components.card: evidence id component-00000000 not found in research/evidence.json']);
});

await test('checkComponents: state layer must be a color, inherited names are not variants, citations match the type (verifier round 1)', () => {
  const spec = structuredClone(fernSpec);
  spec.components.button.foundation.stateLayer = 'container.radius';
  spec.components.button.defaults = { variant: 'constructor', size: 'toString' };
  spec.components.button.tokens['container.constructor'] = 'none';
  spec.components.card.foundation.disabled = 'none';
  spec.components.card.states.push('disabled');
  spec.components.card.evidence = ['component-7d39256d'];
  const { errors, warnings } = checkComponents(spec, fernT, { evidence: fernEv });
  has(errors, /button\.foundation\.stateLayer: "radius" is not a color property/);
  has(errors, /button\.defaults\.variant: "constructor" is not a variant/);
  has(errors, /button\.defaults\.size: "toString" is not a size/);
  has(errors, /button\.tokens\.container\.constructor: unknown property "constructor"/);
  has(errors, /card\.foundation\.disabled: "none" but "disabled" is in states/);
  has(warnings, /card: evidence id component-7d39256d is a button, not a card/);
});

await test('checkComponents: the structured api (D39) needs variant, size and statesController and sane defaults', () => {
  const spec = structuredClone(fernSpec);
  const b = spec.components.button;
  assert.deepEqual(validate(SCHEMA, spec), []);
  const without = structuredClone(spec);
  delete without.components.card.api;
  has(validate(SCHEMA, without), /api/);
  b.api = b.api.filter((p) => !['size', 'statesController'].includes(p.name));
  b.api.find((p) => p.name === 'variant').default = 'ghost';
  b.api.push({ name: 'label', type: 'String' }, { name: 'key', type: 'Key?' }, { name: 'tone', type: 'int' }, { name: 'dense', type: 'bool', required: true, default: 'false' });
  spec.components.card.api.find((p) => p.name === 'variant').type = 'FernhillTileVariant';
  const { errors } = checkComponents(spec, fernT);
  has(errors, /button\.api: needs a "size" parameter \(FernhillButtonSize, default medium\)/);
  has(errors, /button\.api: a control with hover, focus or pressed states needs a statesController/);
  has(errors, /button\.api\.variant: default must be primary/);
  has(errors, /button\.api\[\d+\]: duplicate parameter "label"/);
  has(errors, /button\.api\[\d+\]: key is implied/);
  has(errors, /"tone" is optional, not nullable \(int\) and has no default/);
  has(errors, /"dense" is required and has a default/);
  has(errors, /card\.api\.variant: type must be FernhillCardVariant/);
  // Enum defaults may be bare, dotted or qualified.
  for (const d of ['primary', '.primary', 'FernhillButtonVariant.primary']) {
    const ok = structuredClone(fernSpec);
    ok.components.button.api.find((p) => p.name === 'variant').default = d;
    assert.deepEqual(checkComponents(ok, fernT).errors, [], d);
  }
});

await test('every property maps to a semantic group the tokens schema has', () => {
  const groups = new Set(Object.keys(fernT.semantic));
  assert.deepEqual(Object.values(COMPONENT_PROPERTIES).filter((g) => !groups.has(g)), []);
});

// ---- evidence ids for components are stable (P-21)

await test('merge: a component keeps its id when its crops move (another host, port or run)', async () => {
  const dir = join(ROOT, 'out/test/merge-stable');
  await rm(dir, { recursive: true, force: true });
  const value = (folder) => ({ id: 'button-abc123', type: 'button', default: { styles: { color: '#000000' }, crop: `research/fernhill/${folder}/crops/button-1-default-1440.png` }, states: {} });
  for (const folder of ['components-a.example', 'components-b.example']) {
    await mkdir(join(dir, 'research/fernhill', folder), { recursive: true });
    await writeFile(join(dir, 'research/fernhill', folder, 'candidates.json'), JSON.stringify({ source: { id: `fernhill:components:${folder}`, type: 'computed-style', brand: 'fernhill', status: 'ok' }, candidates: [{ kind: 'component', brand: 'fernhill', value: value(folder), count: 2, sources: [{ source: folder }] }] }));
  }
  await cp(join(ROOT, 'engine/schema'), join(dir, 'schema'), { recursive: true });
  const cfg = await json('fixtures/fernhill/brand.config.json');
  cfg.brands[0].urls = [];
  await writeFile(join(dir, 'brand.config.json'), JSON.stringify(cfg));
  const ev = await mergeEvidence(dir);
  const comps = ev.candidates.filter((c) => c.kind === 'component');
  assert.equal(comps.length, 1);
  assert.equal(comps[0].id, evidenceId('component', 'button-abc123', 'fernhill'));
  assert.equal(comps[0].count, 4);
});

// ---- summary: styles matched to tokens

await test('summarize: styles match semantic tokens exactly, near (≈) or not at all', () => {
  const idx = tokenIndex(fernT);
  assert.deepEqual(matchStyle(idx, 'backgroundColor', '#8F4516'), { ref: '{semantic.color.primary}', exact: true, note: '', also: ['{core.color.ember.700}'] });
  assert.equal(matchStyle(idx, 'borderRadius', '8px').ref, '{semantic.radius.control}');
  const near = matchStyle(idx, 'borderRadius', '22px');
  assert.ok(!near.exact && near.ref === '{semantic.radius.container}');
  assert.equal(matchStyle(idx, 'borderRadius', '50%').ref, '{semantic.radius.chip}');
  assert.equal(matchStyle(idx, 'backgroundColor', 'transparent').ref, 'none');
  assert.equal(matchStyle(idx, 'backgroundColor', '#61CE70'), null);
  assert.match(matchStyle(idx, 'boxShadow', '#2F669040 0px 0px 0px 3px').note, /spread ring/);
  assert.equal(matchStyle(idx, 'cursor', 'pointer'), undefined);
  const groups = summarizeComponents(fernEv, fernT);
  const button = groups.find((g) => g.type === 'button');
  assert.ok(button.variants.length >= 4);
  const text = formatSummary(groups, CORE_TYPES);
  assert.match(text, /## text-field \(1 variant\)/);
  assert.match(text, /no evidence \(gaps unless found by hand\): icon, sheet/);
  assert.doesNotMatch(text, /cursor/);
});

// ---- review data and applying a review

const R = join(ROOT, 'out/test/component-review');
await rm(R, { recursive: true, force: true });
await mkdir(join(R, 'tokens'), { recursive: true });
await mkdir(join(R, 'components'), { recursive: true });
await mkdir(join(R, 'research'), { recursive: true });
await cp(join(ROOT, 'fixtures/fernhill/tokens.json'), join(R, 'tokens/tokens.json'));
await cp(join(ROOT, 'fixtures/fernhill/brand.config.json'), join(R, 'brand.config.json'));
await cp(join(ROOT, 'fixtures/fernhill/components.json'), join(R, 'components/components.json'));
await cp(join(ROOT, 'fixtures/fernhill/evidence.json'), join(R, 'research/evidence.json'));
await cp(join(ROOT, 'fixtures/fernhill/research/fernhill'), join(R, 'research/fernhill'), { recursive: true });
const review = await buildComponentReview(R);

await test('review: one doc per spec with rows, cited evidence with crops to upload, resolved tokens', () => {
  assert.deepEqual(review.components.map((c) => c.id), ['button', 'text-field', 'card']);
  const b = review.components[0];
  assert.equal(b.className, 'FernhillButton');
  assert.equal(b.rows.length, specRows(fernSpec.components.button).length);
  assert.ok(b.rows.some((r) => r.scope === 'variants.primary.tokens' && r.key === 'container.background'));
  assert.ok(review.components[1].rows.some((r) => r.scope === 'variants.standard.states.focus'));
  assert.ok(b.evidence.every((e) => e.crop && e.cropUrl === null));
  assert.ok(b.evidence[0].states.length === 4 && b.evidence[0].states.every((s) => s.crop));
  assert.equal(review.uploads.length, 26);
  assert.ok(review.gaps.length === fernSpec.gaps.length && review.gaps.every((g) => g.note === '' && g.request === false));
  assert.equal(review.meta.tokens['{semantic.type.label.lg}'].light.fontSize, 16);
  assert.equal(review.meta.tokens['{semantic.color.primary}'].dark, '#E9965A');
  assert.ok(review.components.every((c) => c.decision === 'pending' && c.note === '' && Object.keys(c.edits).length === 0));
});

await test('apply: edits, accept, changes, reject and gap requests', () => {
  const spec = structuredClone(fernSpec);
  const doc = (id, data) => ({ id, data: { ...review.components.find((c) => c.id === id), ...data } });
  const r = applyComponentReview(spec, fernT, {
    components: [
      doc('button', { decision: 'accept', note: 'Pill shape later', edits: { 'tokens|container.radius': '{semantic.radius.chip}', 'variants.ghost.tokens|label.foreground': '{semantic.color.on-surface}', 'tokens|container.gap': '{semantic.color.primary}' } }),
      doc('text-field', { decision: 'changes', note: 'Use the focus-ring color for focus', edits: { 'variants.standard.states.focus|field.border-color': '{semantic.color.focus-ring}' } }),
      doc('card', { decision: 'reject', note: 'Cards come from the app, not the site' }),
    ],
    gaps: [{ id: 'gap-chip', type: 'chip', note: '', request: true }, { id: 'gap-badge', type: 'badge', note: 'Not needed', request: false }, { id: 'gap-radio', type: 'radio', note: '', request: false }],
  }, { stamp: '2026-11-25' });
  assert.equal(spec.components.button.tokens['container.radius'], '{semantic.radius.chip}');
  assert.equal(spec.components.button.variants.ghost.tokens['label.foreground'], '{semantic.color.on-surface}');
  assert.equal(spec.components.button.tokens['container.gap'], '{semantic.spacing.gap-sm}', 'a wrong-group edit is reverted');
  assert.ok(r.rework.some((x) => x.id === 'button' && /container\.gap.*refused/.test(x.reason)));
  assert.equal(spec.components.button.status, 'accepted');
  assert.deepEqual(spec.components.button.review, { decision: 'accept', note: 'Pill shape later', at: '2026-11-25' });
  assert.equal(spec.components['text-field'].status, 'changes');
  assert.equal(spec.components['text-field'].variants.standard.states.focus['field.border-color'], '{semantic.color.focus-ring}');
  assert.ok(!spec.components.card);
  const gap = spec.gaps.find((g) => g.type === 'card');
  assert.ok(gap.rejected && gap.why === 'Cards come from the app, not the site' && gap.evidence.includes('component-590c3bdc'));
  assert.ok(r.rework.some((x) => x.id === 'gap-chip') && r.rework.some((x) => x.id === 'gap-badge' && x.note === 'Not needed') && !r.rework.some((x) => x.id === 'gap-radio'));
  assert.deepEqual(validate(SCHEMA, spec), []);
  assert.deepEqual(checkComponents(spec, fernT, { evidence: fernEv }).errors, []);
  assert.match(decisionEntry(r, '2026-11-25'), /1 accepted, 1 rejected \(now gaps\)/);
});

await test('apply: edits outside the spec\'s token rows, unknown decisions and hostile keys are refused; the result validates (verifier round 1)', () => {
  const spec = structuredClone(fernSpec);
  const doc = (id, data) => ({ ...review.components.find((c) => c.id === id), ...data });
  const r = applyComponentReview(spec, fernT, {
    components: [
      doc('button', { decision: 'accepted', edits: {
        'variants.bogus.tokens|container.background': '{semantic.color.primary}',
        'variants.primary.states.selected|container.background': '{semantic.color.primary}',
        'variants.primary.states.dragged|container.background': '{semantic.color.primary}',
        'tokens|container.background|x': '{semantic.color.primary}',
        'anatomy|0': 'none',
        '__proto__|polluted': 'yes',
        'name|x': 'none',
        'variants.primary.states.hover|container.background': '{semantic.color.secondary}',
      } }),
      doc('card', { decision: 'reject', edits: { 'tokens|container.radius': '{semantic.radius.control}' } }),
    ],
    gaps: [],
  }, { schema: SCHEMA });
  assert.equal(({}).polluted, undefined, 'Object.prototype untouched');
  assert.deepEqual(r.changes.map((c) => `${c.id} ${c.path}`), ['button variants.primary.states.hover.container.background'], 'only a real token row changes; a rejected spec logs no edits');
  assert.equal(r.rework.filter((x) => x.id === 'button' && /refused/.test(x.reason)).length, 7);
  assert.ok(r.rework.some((x) => /unknown decision "accepted"/.test(x.reason)));
  assert.equal(spec.components.button.status, 'accepted', 'status unchanged by an unknown decision');
  assert.ok(!spec.components.button.review);
  assert.ok(!spec.components.button.variants.bogus && !spec.components.button.variants.primary.states.selected);
  assert.deepEqual(validate(SCHEMA, spec), []);
  assert.deepEqual(checkComponents(spec, fernT).errors, []);
});

await test('apply: unreviewed components stay proposed and are counted pending', () => {
  const spec = structuredClone(fernSpec);
  for (const c of Object.values(spec.components)) c.status = 'proposed';
  const r = applyComponentReview(spec, fernT, { components: review.components, gaps: [] });
  assert.equal(r.pending.length, 3);
  assert.ok(Object.values(spec.components).every((c) => c.status === 'proposed' && !c.review));
  assert.match(decisionEntry(r), /Confirm\?\*\* yes/);
});

console.log(`component-specs: ${n} ok`);

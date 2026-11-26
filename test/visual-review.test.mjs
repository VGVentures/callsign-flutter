// M6 visual review: engine/scripts/review/visual.mjs on a fernhill scaffold with the M1 reference widgets, tests,
// goldens and research; the page (skills/flutter-verify/assets/visual-review.html) in Chromium on a stubbed db; and
// apply-visual.mjs on what the page writes (and on hostile input).
// Usage: node test/visual-review.test.mjs [--no-render]   (--no-render skips the platform-golden render: npm test --fast)
import assert from 'node:assert/strict';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { scaffold } from '../scripts/scaffold.mjs';
import { buildVisualReview, invisibleContainers, over } from '../engine/scripts/review/visual.mjs';
import { applyVisualReview, visualDecisionEntry } from '../engine/scripts/review/apply-visual.mjs';
import { validate } from '../engine/scripts/lib/schema.mjs';
import { serve } from './lib/serve.mjs';
import { stub } from './lib/db-stub.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RENDER = !process.argv.includes('--no-render');
const DIR = join(ROOT, 'out/test/_visual');
const REF = join(ROOT, 'fixtures/fernhill/expected/packages/fernhill_ui');
const PKG = join(DIR, 'packages/fernhill_ui');
let n = 0;
const test = async (name, fn) => { try { await fn(); n++; } catch (e) { throw new Error(`${name}: ${e.message}`, { cause: e }); } };
const json = async (p) => JSON.parse(await readFile(join(ROOT, p), 'utf8'));

await rm(DIR, { recursive: true, force: true });
await scaffold({ config: join(ROOT, 'fixtures/fernhill/brand.config.json'), tokens: join(ROOT, 'fixtures/fernhill/tokens.json'), components: join(ROOT, 'fixtures/fernhill/components.json'), out: DIR, pubGet: RENDER, log: () => {} });
await cp(join(REF, 'lib/src/widgets'), join(PKG, 'lib/src/widgets'), { recursive: true });
await cp(join(REF, 'test/src/widgets'), join(PKG, 'test/src/widgets'), { recursive: true });
await cp(join(ROOT, 'fixtures/fernhill/research'), join(DIR, 'research'), { recursive: true });
await cp(join(ROOT, 'fixtures/fernhill/evidence.json'), join(DIR, 'research/evidence.json'));
const T = await json('fixtures/fernhill/tokens.json');
const fixtureSpec = await json('fixtures/fernhill/components.json');
// Planted: the card spec before D45, whose elevated card is the page surface with a shadow that does not show in dark.
const spec = structuredClone(fixtureSpec);
spec.components.card.variants.elevated.tokens['container.background'] = '{semantic.color.surface}';
await writeFile(join(DIR, 'components/components.json'), JSON.stringify(spec, null, 2) + '\n');

await test('over: a shadow color blends over the surface by its alpha', () => {
  assert.equal(over('#00000000', '#FFFFFF'), '#FFFFFF');
  assert.equal(over('#000000FF', '#FFFFFF'), '#000000');
  assert.equal(over('#00000080', '#FFFFFF'), '#7F7F7F');
});

await test('invisibleContainers: a dark elevated card on the page surface with a shadow that does not show (P-33)', () => {
  assert.deepEqual(invisibleContainers(fixtureSpec.components.card, T), [], 'fernhill raises its elevated card (D45)');
  const found = invisibleContainers(spec.components.card, T);
  assert.deepEqual(found.map((f) => [f.variant, f.part, f.theme]), [['elevated', 'container', 'dark']]);
  // A border, or a container color, makes it visible.
  const bordered = structuredClone(spec.components.card);
  bordered.variants.elevated.tokens['container.border-color'] = '{semantic.color.outline-muted}';
  assert.deepEqual(invisibleContainers(bordered, T), []);
  const tonal = structuredClone(spec.components.card);
  tonal.variants.elevated.tokens['container.background'] = '{semantic.color.surface-container}';
  assert.deepEqual(invisibleContainers(tonal, T), []);
  assert.deepEqual(invisibleContainers(spec.components.button, T), []);
});

const review = await buildVisualReview(DIR, { render: RENDER, platform: RENDER ? undefined : 'macos' });
await test('build: one doc per spec, goldens by fixed name, cited crops, findings only where due', async () => {
  assert.deepEqual(review.components.map((c) => c.id), ['button', 'text-field', 'card']);
  const btn = review.components[0];
  assert.deepEqual(btn.goldens.map((g) => g.kind).sort(), ['sizes_x1.0', 'sizes_x2.0', 'states_dark', 'states_light']);
  assert.ok(btn.goldens.every((g) => g.ci?.startsWith('packages/fernhill_ui/test/src/widgets/goldens/ci/')));
  assert.deepEqual(btn.goldens.find((g) => g.kind === 'states_dark').theme, 'dark');
  assert.ok(btn.evidence.length >= 3 && btn.evidence.every((e) => e.crops.length && e.crops[0].state === 'default'));
  assert.ok(btn.evidence.some((e) => e.variant === 'primary'));
  assert.deepEqual(review.components.map((c) => c.findings.length), [0, 0, 1], JSON.stringify(review.components.map((c) => c.findings)));
  assert.match(review.components[2].findings[0], /static elevated card is invisible in the dark theme/);
  if (RENDER) {
    assert.ok(btn.goldens.every((g) => g.platform && /goldens\/(macos|linux|windows)\//.test(g.platform)), 'platform renders exist');
    assert.ok(review.uploads.some((u) => /goldens\/(macos|linux|windows)\//.test(u)));
  }
  assert.ok(review.uploads.some((u) => u.startsWith('research/')));
});

await test('build: an unbuilt widget and a missing golden are findings', async () => {
  await rm(join(PKG, 'test/src/widgets/goldens/ci/fernhill_text_field_states_dark.png'));
  await rm(join(PKG, 'lib/src/widgets/molecules/fernhill_card.dart'));
  const r = await buildVisualReview(DIR, { render: false, platform: 'macos' });
  assert.match(r.components[1].findings.join('\n'), /no CI golden fernhill_text_field_states_dark\.png/);
  assert.match(r.components[2].findings.join('\n'), /FernhillCard is not built/);
  await cp(join(REF, 'test/src/widgets/goldens/ci/fernhill_text_field_states_dark.png'), join(PKG, 'test/src/widgets/goldens/ci/fernhill_text_field_states_dark.png'));
  await cp(join(REF, 'lib/src/widgets/molecules/fernhill_card.dart'), join(PKG, 'lib/src/widgets/molecules/fernhill_card.dart'));
});

// ---- The page, on a stubbed db. Images are served next to the page by their repo paths.
await cp(join(ROOT, 'skills/flutter-verify/assets/visual-review.html'), join(DIR, 'visual-review.html'));
for (const c of review.components) {
  for (const g of c.goldens) g.url = g.platform ?? g.ci;
  for (const e of c.evidence) for (const k of e.crops) k.url = k.crop;
}
review.components[0].rules = [...(review.components[0].rules ?? []), '<img src=x onerror="window.__xss=1">'];
const seed = { 'meta/run': review.meta, ...Object.fromEntries(review.components.map((c) => [`components/${c.id}`, c])) };
const site = await serve(DIR);
const browser = await chromium.launch();
async function open({ mode = 'db', width = 1280, scheme = 'light' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('dialog', (d) => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.addInitScript(stub, { seed, mode });
  await page.goto(site.url + 'visual-review.html');
  return { page, ctx, errors };
}
try {
  await test('page: a tab per component, renders and crops load, findings first, hostile text escaped', async () => {
    const { page, ctx, errors } = await open();
    await page.waitForSelector('#nav [data-goto]');
    assert.equal(await page.locator('#nav [data-goto]').count(), 3);
    await page.waitForSelector('.render img');
    assert.equal(await page.locator('.render img').count(), review.components[0].goldens.length);
    assert.ok(await page.locator('.crop img').count() >= 5);
    await page.evaluate(() => { for (const i of document.images) i.loading = 'eager'; });
    await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 10000 });
    assert.equal(await page.evaluate(() => window.__xss), undefined);
    await page.click('#nav [data-goto="card"]');
    await page.waitForSelector('.findings');
    assert.match(await page.locator('.findings').innerText(), /invisible in the dark theme/);
    assert.match(await page.locator('#nav [data-goto="card"]').innerText(), /1 finding/);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  await test('page: decisions and notes are written; through apply-visual they become fixes and a gap', async () => {
    const { page, ctx, errors } = await open();
    await page.waitForSelector('[data-decide="match"]');
    await page.click('[data-decide="match"]');
    await page.waitForFunction(() => window.__writes.some((w) => w.path === 'components/button' && w.data.decision === 'match'));
    await page.click('#nav [data-goto="card"]');
    await page.fill('[data-note]', 'The dark elevated card disappears into the page; give it a tonal surface.');
    await page.click('[data-decide="gap"]');
    await page.waitForFunction(() => window.__writes.some((w) => w.path === 'components/card' && w.data.decision === 'gap'));
    await page.click('#nav [data-goto="text-field"]');
    await page.fill('[data-note]', 'Helper text sits too close to the box.');
    await page.click('[data-decide="fix"]');
    await page.waitForFunction(() => window.__writes.some((w) => w.path === 'components/text-field' && w.data.decision === 'fix'));
    await page.waitForSelector('#nav [data-goto="card"] .glyph.gap');
    assert.match(await page.locator('#counts').innerText(), /^1 match · 1 to fix · 1 gaps · 0 to review$/);
    const writes = await page.evaluate(() => window.__writes);
    const last = {};
    for (const w of writes) last[w.path.split('/')[1]] = { ...last[w.path.split('/')[1]], ...w.data };
    const r = await applyVisualReview(DIR, { components: Object.entries(last).map(([id, d]) => ({ id, ...d })) });
    assert.deepEqual([r.match.map((x) => x.id), r.fix.map((x) => x.id), r.gap.map((x) => x.id)], [['button'], ['text-field'], ['card']]);
    assert.deepEqual(JSON.parse(await readFile(join(DIR, '.forge/visual-fixes.json'), 'utf8')), [{ id: 'text-field', className: 'FernhillTextField', note: 'Helper text sits too close to the box.' }]);
    const gaps = JSON.parse(await readFile(join(DIR, 'docs/gaps.json'), 'utf8'));
    assert.deepEqual(validate(await json('engine/schema/gaps.schema.json'), gaps), []);
    const g = gaps.gaps.filter((x) => x.title === 'FernhillCard differs from the evidence');
    assert.equal(g.length, 1);
    assert.match(g[0].detail, /tonal surface/);
    assert.match(visualDecisionEntry(r), /Matches: FernhillButton|matches: FernhillButton/);
    // A second apply updates the gap in place.
    await applyVisualReview(DIR, { components: [{ id: 'card', decision: 'gap', note: 'Second note.' }] });
    const again = JSON.parse(await readFile(join(DIR, 'docs/gaps.json'), 'utf8')).gaps.filter((x) => x.title === 'FernhillCard differs from the evidence');
    assert.equal(again.length, 1);
    assert.equal(again[0].id, g[0].id);
    assert.match(again[0].detail, /Second note/);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  await test('page: no db shows a notice; phone width never scrolls sideways; dark scheme renders', async () => {
    const a = await open({ mode: 'null' });
    await a.page.waitForSelector('text=needs claude.ai');
    await a.ctx.close();
    const b = await open({ width: 390, scheme: 'dark' });
    await b.page.waitForSelector('.render img');
    assert.ok(await b.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await mkdir(join(ROOT, 'out/review-screens'), { recursive: true });
    await b.page.screenshot({ path: join(ROOT, 'out/review-screens/visual-review-390-dark.png'), fullPage: true });
    assert.deepEqual(b.errors, []);
    await b.ctx.close();
  });
} finally {
  await browser.close();
  site.close();
}

await test('apply: hostile input is refused, and fix or gap without a note is refused', async () => {
  const r = await applyVisualReview(DIR, { components: [
    { id: '__proto__', decision: 'gap', note: 'x' }, { id: 'nope', decision: 'match' }, { id: 'button', decision: 'ship-it' },
    { id: 'card', decision: 'fix', note: '   ' }, { id: 'button', decision: 'match', note: 42 }, { id: 'button', decision: 'gap', note: 'again' },
  ] });
  assert.equal(r.refused.length, 5, r.refused.join('\n'));
  assert.match(r.refused.join('\n'), /button: listed twice/);
  assert.deepEqual(r.match.map((x) => [x.id, x.note]), [['button', '']]);
  await assert.rejects(() => applyVisualReview(DIR, {}).then((x) => { if (x.errors.length) throw new Error(x.errors[0]); }), /no components array/);
});

await writeFile(join(DIR, '.forge/.keep'), '');
console.log(`visual-review: ${n} ok`);

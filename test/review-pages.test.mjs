// The two review pages (skills/flutter-synthesize/assets/findings.html and
// skills/flutter-components/assets/components-review.html) load in Chromium against a stubbed window.claude whose
// db is seeded from buildFindings / buildComponentReview run on fixtures/fernhill. Checks they render every section
// and component, write the fields apply-findings.mjs and apply-review.mjs read back, show a notice without a db,
// log no console errors and never scroll sideways at phone width. Screenshots land in out/review-screens/.
import { cp, mkdir, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './lib/serve.mjs';
import { ROOT } from './lib/research-root.mjs';
import { buildFindings } from '../engine/scripts/synthesize/findings.mjs';
import { buildComponentReview } from '../engine/scripts/components/review.mjs';
import { applyReview } from '../engine/scripts/synthesize/apply-findings.mjs';
import { applyComponentReview } from '../engine/scripts/components/apply-review.mjs';
import { validate, checkTokens, checkComponents } from '../engine/scripts/lib/schema.mjs';

let n = 0;
const test = async (name, fn) => { try { await fn(); n++; } catch (e) { throw new Error(`${name}: ${e.message}`, { cause: e }); } };

// ---- A throwaway generated-repo root from fixtures/fernhill, with both pages beside it so crops load by relative path.
const DIR = join(ROOT, 'out/test/review-pages');
await rm(DIR, { recursive: true, force: true });
await mkdir(join(DIR, 'tokens'), { recursive: true });
await mkdir(join(DIR, 'components'), { recursive: true });
await cp(join(ROOT, 'fixtures/fernhill/research'), join(DIR, 'research'), { recursive: true });
await cp(join(ROOT, 'fixtures/fernhill/tokens.json'), join(DIR, 'tokens/tokens.json'));
await cp(join(ROOT, 'fixtures/fernhill/brand.config.json'), join(DIR, 'brand.config.json'));
await cp(join(ROOT, 'fixtures/fernhill/components.json'), join(DIR, 'components/components.json'));
await cp(join(ROOT, 'fixtures/fernhill/evidence.json'), join(DIR, 'research/evidence.json'));
await cp(join(ROOT, 'skills/flutter-synthesize/assets/findings.html'), join(DIR, 'findings.html'));
await cp(join(ROOT, 'skills/flutter-components/assets/components-review.html'), join(DIR, 'components-review.html'));

const findings = await buildFindings(DIR);
const review = await buildComponentReview(DIR);
// The skill fills cropUrl after uploading each crop as an asset; here the crops are served next to the page.
const fillCrops = (e) => { if (!e || e.missing) return; e.cropUrl = e.crop; for (const s of e.states ?? []) s.cropUrl = s.crop; };
for (const c of review.components) c.evidence.forEach(fillCrops);
for (const g of review.gaps) g.evidence.forEach(fillCrops);
// One hostile string, to prove it is escaped and not run.
review.gaps[0].why += ' <img src=x onerror="window.__xss=1">';

const seedFindings = { 'meta/run': findings.meta, ...Object.fromEntries(findings.sections.map((s) => [`sections/${s.id}`, s])), ...Object.fromEntries(findings.items.map((i) => [`items/${i.id}`, i])) };
const seedReview = { 'meta/run': review.meta, ...Object.fromEntries(review.components.map((c) => [`components/${c.id}`, c])), ...Object.fromEntries(review.gaps.map((g) => [`gaps/${g.id}`, g])) };

// ---- The stub: exactly the db calls the pages make (doc, collection, orderBy, onSnapshot, get, update, set).
function stub({ seed, mode }) {
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const store = new Map(Object.entries(seed ?? {}).map(([k, v]) => [k, clone(v)]));
  const writes = (window.__writes = []);
  const listeners = new Set();
  const docSnap = (path) => { const d = store.get(path); return { id: path.split('/').pop(), exists: !!d, data: () => (d ? clone(d) : undefined), metadata: { fromCache: false, hasPendingWrites: false } }; };
  const qSnap = (coll, field) => {
    const docs = [...store.keys()].filter((p) => p.split('/').length === 2 && p.startsWith(coll + '/')).map(docSnap);
    if (field) docs.sort((a, b) => (a.data()[field] ?? Infinity) - (b.data()[field] ?? Infinity));
    return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } };
  };
  const notify = (path) => setTimeout(() => { for (const l of listeners) if (l.coll === path.split('/')[0]) l.next(qSnap(l.coll, l.field)); }, 0);
  const merge = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a?.[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge(a[k], v) : v; return o; };
  const doc = (path) => ({
    id: path.split('/').pop(), path,
    get: async () => docSnap(path),
    set: async (data) => { writes.push({ op: 'set', path, data: clone(data) }); store.set(path, clone(data)); notify(path); },
    update: async (data) => {
      if (!store.has(path)) throw { code: 'invalid_argument', message: 'no such document' };
      writes.push({ op: 'update', path, data: clone(data) }); store.set(path, merge(store.get(path), clone(data))); notify(path);
    },
  });
  const query = (coll, field) => ({
    path: coll,
    orderBy: (f) => query(coll, f),
    get: async () => qSnap(coll, field),
    doc: (id) => doc(`${coll}/${id}`),
    onSnapshot(next) { const l = { coll, field, next }; listeners.add(l); setTimeout(() => next(qSnap(coll, field)), 0); return () => listeners.delete(l); },
  });
  const db = { doc, collection: (c) => query(c) };
  window.claude = { use: async (name) => (mode === 'null' ? null : name === 'db' ? db : name === 'user' ? { can: async () => true } : null) };
}

const site = await serve(DIR);
const browser = await chromium.launch();
const SHOTS = join(ROOT, 'out/review-screens');
await mkdir(SHOTS, { recursive: true });

async function open(file, { seed, mode = 'db', width = 1280, scheme = 'light' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: scheme });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('dialog', (d) => { errors.push('dialog: ' + d.message()); d.dismiss(); });
  await page.addInitScript(stub, { seed, mode });
  await page.goto(site.url + file);
  return { page, ctx, errors };
}
const writesTo = (page, path) => page.evaluate((p) => window.__writes.filter((w) => w.path === p), path);
const waitWrite = (page, path, pred) => page.waitForFunction(([p, src]) => window.__writes.some((w) => w.path === p && new Function('w', `return ${src}`)(w)), [path, pred], { timeout: 5000 });
// The docs as the page left them: the seed with every recorded write applied, the way the stub (and the db) merges.
async function finalDocs(page, seed) {
  const merge = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a?.[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge(a[k], v) : v; return o; };
  const docs = JSON.parse(JSON.stringify(seed));
  for (const w of await page.evaluate(() => window.__writes)) docs[w.path] = w.op === 'set' ? w.data : merge(docs[w.path] ?? {}, w.data);
  return (coll) => Object.entries(docs).filter(([k]) => k.startsWith(coll + '/')).map(([k, data]) => ({ id: k.split('/')[1], data }));
}
const json = async (p) => JSON.parse(await readFile(join(ROOT, p), 'utf8'));
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

try {
  // ---------------- Findings ----------------
  await test('findings: every section is a tab, the colors section renders with its roles preview', async () => {
    const { page, ctx, errors } = await open('findings.html', { seed: seedFindings });
    await page.waitForSelector('#nav [data-tab]');
    assert.equal(await page.locator('#nav [data-tab]').count(), findings.sections.length);
    await page.waitForSelector('[data-theme-preview]');
    assert.equal(await page.locator('[data-theme-preview]').count(), findings.meta.themes.length, 'a roles panel per theme');
    assert.ok(await page.locator('input[data-value="semantic__color__primary"]').count(), 'primary is editable');
    assert.ok(await page.locator('text=Derived: confirm').count(), 'derived items are marked');
    for (const s of findings.sections) {
      await page.click(`#nav [data-tab="${s.id}"]`);
      await page.waitForSelector(`#sec-${s.id}`);
      assert.equal(await page.locator(`#sec-${s.id} [data-item]`).count(), s.count, `${s.id} item count`);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  await test('findings: the contrast section shows the failing dark focus-ring pair, read-only, with its ratio', async () => {
    const check = findings.items.find((i) => i.path === 'contrast.dark.focus-ring.surface');
    assert.ok(check, 'the fixture has the failing pair');
    const { page, ctx, errors } = await open('findings.html', { seed: seedFindings });
    await page.waitForSelector('#nav [data-tab="contrast"]');
    await page.click('#nav [data-tab="contrast"]');
    const row = page.locator(`[data-item="${check.id}"]`);
    await row.waitFor();
    const text = await row.innerText();
    assert.match(text, /Focus ring on Surface/);
    assert.ok(text.includes(check.proposed), text);
    assert.match(await row.locator('.ratio').innerText(), /^\d+(\.\d+)?:1$/);
    assert.equal(await row.locator('input').count(), 0, 'no input on a check');
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  await test('findings: editing a color writes value; approving a section writes decision', async () => {
    const { page, ctx, errors } = await open('findings.html', { seed: seedFindings });
    const hexInput = page.locator('input[data-value="semantic__color__primary"]');
    await hexInput.waitFor();
    await hexInput.fill('#123456');
    await hexInput.press('Enter');
    await waitWrite(page, 'items/semantic__color__primary', "w.data.value === '#123456'");
    await page.waitForSelector('[data-item="semantic__color__primary"] .badge--info');
    // An edited number re-derives its sample from the value, not item.css.
    await page.click('#nav [data-tab="shape"]');
    const radius = page.locator('input[data-value="semantic__radius__control"]');
    await radius.fill('12');
    await radius.press('Enter');
    await waitWrite(page, 'items/semantic__radius__control', "w.data.value === '12'");
    await page.waitForFunction(() => document.querySelector('[data-item="semantic__radius__control"] .box')?.style.borderRadius === '12px');
    await page.click('#nav [data-tab="colors"]');
    await page.click('#sec-colors [data-decide="approve"]');
    await waitWrite(page, 'sections/colors', "w.data.decision === 'approve'");
    await page.waitForSelector('#nav [data-tab="colors"] .glyph.approve');
    assert.match(await page.locator('#counts').innerText(), /^1 of \d+ sections reviewed$/);
    // Round trip: what the page wrote, through apply-findings, gives valid tokens with the edits in them.
    const coll = await finalDocs(page, seedFindings);
    const T = await json('fixtures/fernhill/tokens.json');
    const schema = await json('engine/schema/tokens.schema.json');
    const r = applyReview(T, { sections: coll('sections'), items: coll('items') }, { schema });
    assert.equal(T.core.color.ember['700'].$value, '#123456');
    assert.equal(T.core.radius.md.$value, 12);
    assert.ok(r.accepted.length > 0 && r.accepted.every((i) => i.section === 'colors'));
    assert.deepEqual([...validate(schema, T), ...checkTokens(T)], []);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  // ---------------- Component review ----------------
  const button = review.components.find((c) => c.id === 'button');
  await test('components: a tab per component plus gaps; the button preview draws variants x states', async () => {
    const { page, ctx, errors } = await open('components-review.html', { seed: seedReview });
    await page.waitForSelector('#nav [data-tab]');
    await page.waitForSelector('[data-mock]');
    assert.equal(await page.locator('#nav [data-tab]').count(), review.components.length + 1);
    assert.equal(await page.locator('[data-mock]').count(), button.variants.length * (button.states.length + 1));
    assert.equal(await page.locator('[data-mock]').count(), 25);
    assert.ok(await page.locator('.rules li').count() >= 1, 'evidence vs spec rules are shown');
    assert.ok(await page.locator('.crop img').count() >= 5, 'crops load');
    for (const c of review.components) {
      await page.click(`#nav [data-tab="${c.id}"]`);
      await page.waitForSelector(`#c-${c.id}`);
      assert.equal(await page.locator(`#c-${c.id} select[data-row]`).count(), c.rows.length, `${c.id} rows`);
      assert.equal(await page.locator(`#c-${c.id} [data-mock]`).count(), c.variants.length * (c.states.length + 1), `${c.id} mocks`);
    }
    // The theme toggle redraws values in the other theme.
    await page.click('#nav [data-tab="button"]');
    await page.click('[data-theme-pick="dark"]');
    await page.waitForSelector('#themes [data-theme-pick="dark"][aria-pressed="true"]');
    const darkSurface = review.meta.tokens['{semantic.color.surface}'].dark;
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.mock-stage')).backgroundColor), hexToRgb(darkSurface));
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  await test('components: a token select writes edits; Accept writes decision; Reject confirms first', async () => {
    const { page, ctx, errors } = await open('components-review.html', { seed: seedReview });
    const key = 'variants.primary.tokens|container.background';
    const sel = page.locator(`select[data-row="${key}"]`);
    await sel.waitFor();
    const options = await sel.locator('option').evaluateAll((os) => os.map((o) => o.value));
    const colorRefs = Object.entries(review.meta.tokens).filter(([, t]) => t.group === 'color').map(([r]) => r);
    assert.deepEqual(options, [...colorRefs, 'none'], 'only color tokens, plus none');
    await sel.selectOption('{semantic.color.secondary}');
    await waitWrite(page, 'components/button', `w.data.edits && w.data.edits[${JSON.stringify(key)}] === '{semantic.color.secondary}'`);
    await page.waitForSelector(`tr.edited[data-rowkey="${key}"]`);
    await page.click(`[data-reset="${key}"]`);
    await waitWrite(page, 'components/button', `w.data.edits && w.data.edits[${JSON.stringify(key)}] === '{semantic.color.primary}'`);
    await page.waitForFunction((k) => !document.querySelector(`tr.edited[data-rowkey="${k}"]`), key);
    await page.click('#c-button [data-decide="accept"]');
    await waitWrite(page, 'components/button', "w.data.decision === 'accept'");
    await page.waitForSelector('#nav [data-tab="button"] .glyph.accept');
    await page.click('#nav [data-tab="card"]');
    await page.click('#c-card [data-decide="reject"]');
    await page.waitForSelector('[data-confirm-reject="card"]');
    assert.equal((await writesTo(page, 'components/card')).length, 0, 'nothing written before the confirm');
    await page.fill('[data-note="card"]', 'Not needed in the app.');
    await page.click('[data-confirm-reject="card"]');
    await waitWrite(page, 'components/card', "w.data.decision === 'reject' && w.data.note === 'Not needed in the app.'");
    // Round trip: what the page wrote, through apply-review, gives a valid components.json.
    const coll = await finalDocs(page, seedReview);
    const spec = await json('fixtures/fernhill/components.json');
    const tokens = await json('fixtures/fernhill/tokens.json');
    const schema = await json('engine/schema/component.schema.json');
    const r = applyComponentReview(spec, tokens, { components: coll('components'), gaps: coll('gaps') }, { schema });
    assert.deepEqual(r.changes, [], 'a reset edit is no change');
    assert.equal(spec.components.button.status, 'accepted');
    assert.ok(!spec.components.card && spec.gaps.some((g) => g.type === 'card' && g.rejected && g.why === 'Not needed in the app.'));
    assert.deepEqual([...validate(schema, spec), ...checkComponents(spec, tokens).errors], []);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  await test('components: a gap note and request write note and request; hostile text is escaped', async () => {
    const { page, ctx, errors } = await open('components-review.html', { seed: seedReview });
    await page.waitForSelector('#nav [data-tab="__gaps"]');
    await page.click('#nav [data-tab="__gaps"]');
    assert.equal(await page.locator('[data-gap]').count(), review.gaps.length);
    const g = review.gaps[0].id;
    await page.fill(`[data-gapnote="${g}"]`, 'Check the shop page.');
    await page.locator(`[data-gapnote="${g}"]`).blur();
    await waitWrite(page, `gaps/${g}`, "w.data.note === 'Check the shop page.'");
    await page.check(`[data-request="${g}"]`);
    await waitWrite(page, `gaps/${g}`, 'w.data.request === true');
    assert.equal(await page.evaluate(() => window.__xss), undefined);
    assert.ok((await page.locator(`[data-gap="${g}"]`).innerText()).includes('<img src=x'), 'shown as text');
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  await test('both pages show a notice when use() resolves null', async () => {
    for (const [file, re] of [['findings.html', /needs claude\.ai to load and save findings/], ['components-review.html', /needs claude\.ai to load and save the component review/]]) {
      const { page, ctx, errors } = await open(file, { mode: 'null' });
      await page.waitForSelector('.notice');
      assert.match(await page.locator('.notice').first().innerText(), re, file);
      assert.deepEqual(errors, [], file);
      await ctx.close();
    }
  });

  await test('screenshots at 1280 and 390, light and dark; no sideways scroll at 390', async () => {
    for (const scheme of ['light', 'dark']) {
      for (const width of [1280, 390]) {
        const f = await open('findings.html', { seed: seedFindings, width, scheme });
        await f.page.waitForSelector('[data-theme-preview]');
        assert.ok(await noSideScroll(f.page), `findings ${width} ${scheme} scrolls sideways`);
        await f.page.screenshot({ path: join(SHOTS, `findings-${width}-${scheme}.png`), fullPage: width === 390 ? false : true });
        if (width === 390) await f.page.screenshot({ path: join(SHOTS, `findings-${width}-${scheme}-full.png`), fullPage: true });
        await f.page.click('#nav [data-tab="typography"]');
        await f.page.waitForSelector('#sec-typography');
        assert.ok(await noSideScroll(f.page), `findings typography ${width} ${scheme} scrolls sideways`);
        await f.page.screenshot({ path: join(SHOTS, `findings-typography-${width}-${scheme}.png`), fullPage: true });
        assert.deepEqual(f.errors, []);
        await f.ctx.close();

        const c = await open('components-review.html', { seed: seedReview, width, scheme });
        await c.page.waitForSelector('[data-mock]');
        await c.page.waitForFunction(() => [...document.images].every((i) => i.complete));
        assert.ok(await noSideScroll(c.page), `components ${width} ${scheme} scrolls sideways`);
        await c.page.screenshot({ path: join(SHOTS, `components-${width}-${scheme}.png`), fullPage: true });
        await c.page.click('#nav [data-tab="text-field"]');
        await c.page.waitForSelector('#c-text-field [data-mock]');
        await c.page.screenshot({ path: join(SHOTS, `components-text-field-${width}-${scheme}.png`), fullPage: true });
        await c.page.click('#nav [data-tab="__gaps"]');
        await c.page.waitForSelector('[data-gap]');
        assert.ok(await noSideScroll(c.page), `gaps ${width} ${scheme} scrolls sideways`);
        await c.page.screenshot({ path: join(SHOTS, `components-gaps-${width}-${scheme}.png`), fullPage: false });
        assert.deepEqual(c.errors, []);
        await c.ctx.close();
      }
    }
  });
} finally {
  await browser.close();
  site.close();
}

function hexToRgb(h) {
  const x = h.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

console.log(`review-pages: ${n} ok`);

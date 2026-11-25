// Ported collectors (from callsign-brand-forge): the web collector on the fernhill fixture site finds the brand
// palette and fonts, flags framework and widget defaults as noise, picks the right adapter and downloads the logo and
// the decoy badge; merge-evidence keeps ids stable; a bot challenge fails fast; the asset-package inventory reads
// colors, fonts and traits from a folder and a zip; sample-image reads colors from a screenshot.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { serve } from './lib/serve.mjs';
import { ROOT, researchRoot } from './lib/research-root.mjs';
import { collectWeb } from '../engine/scripts/collect/web.mjs';
import { mergeEvidence } from '../engine/scripts/collect/merge-evidence.mjs';
import { collectAssets } from '../engine/scripts/collect/assets.mjs';
import { sampleImages } from '../engine/scripts/collect/sample-image.mjs';
import { writeZip } from '../engine/scripts/lib/zip.mjs';

const expected = JSON.parse(await readFile(join(ROOT, 'fixtures/fernhill/site.expected.json'), 'utf8'));
let n = 0;
const test = async (name, fn) => { try { await fn(); n++; } catch (e) { throw new Error(`${name}: ${e.message}`, { cause: e }); } };

const site = await serve(join(ROOT, 'fixtures/fernhill/site'));
let OUT;
try {
  OUT = await researchRoot('collect-web', { urls: [site.url] });
  const summary = await collectWeb({ brand: 'fernhill', url: site.url, pages: 4, root: OUT, log: () => {} });
  // Only the web collector ran: the components partial for this URL is reported missing, not silently covered.
  const ev = await mergeEvidence(OUT);

  await test('web: adapter, status, brand colors and fonts, noise flagged', () => {
    assert.equal(summary.source.adapter, expected.adapter, 'adapter');
    assert.equal(summary.source.status, 'ok', 'source status');
    const colors = ev.candidates.filter((c) => c.kind === 'color');
    for (const hex of expected.colors) assert.ok(colors.some((c) => c.value === hex && !c.noise), `brand color ${hex} found`);
    for (const hex of expected.noiseColors) assert.ok(colors.find((x) => x.value === hex)?.noise, `noise color ${hex} seen and flagged`);
    const fonts = ev.candidates.filter((c) => c.kind === 'font-family');
    for (const f of expected.fonts) assert.ok(fonts.some((c) => c.value === f && !c.noise), `font ${f}`);
    for (const f of expected.noiseFonts) assert.ok(fonts.some((c) => c.value === f && c.noise), `noise font ${f} flagged`);
    assert.ok(fonts.every((c) => c.value !== 'Arial' || c.noise), 'fallback font flagged');
    assert.ok(/button-bg/.test(colors.find((c) => c.value === '#8F4516').role), 'action color seen as button background');
  });

  await test('web: logo and decoy downloaded, motion and gradients discovered', () => {
    const logos = ev.candidates.filter((c) => c.kind === 'logo').map((c) => String(c.value));
    assert.ok(logos.some((l) => l.endsWith(expected.logo)), 'logo downloaded');
    assert.ok(logos.some((l) => l.endsWith(expected.decoy)), 'decoy downloaded (for synthesis to reject)');
    const kind = (k) => ev.candidates.filter((c) => c.kind === k);
    assert.ok(kind('motion-duration').some((c) => c.value === '0.18s'), 'transition duration collected');
    assert.ok(kind('motion-easing').some((c) => /cubic-bezier\(0\.2, 0, 0, 1\)/.test(c.value)), 'easing collected');
    assert.ok(kind('keyframes').some((c) => c.value === 'rise'), '@keyframes collected');
    assert.ok(kind('gradient').some((c) => /linear-gradient/.test(c.value)), 'gradient collected');
    assert.ok(kind('rule').some((c) => c.value === 'honors prefers-reduced-motion'), 'reduced-motion support collected');
  });

  await test('merge: a missing components partial is a failed source, the web partial is ok', () => {
    const host = new URL(site.url).host;
    assert.equal(ev.sources.find((s) => s.id === `fernhill:web:${host}`)?.status, 'ok');
    const comp = ev.sources.find((s) => s.id === `fernhill:components:${host}`);
    assert.equal(comp?.status, 'failed', 'components partial expected for every configured URL');
    assert.match(comp.reason, /no evidence collected/);
  });

  await test('merge: stable ids, late sources, redirects from old sequential ids', async () => {
    assert.ok(ev.candidates.every((c) => /^[a-z][a-z0-9-]*-[0-9a-f]{8}$/.test(c.id)) && new Set(ev.candidates.map((c) => c.id)).size === ev.candidates.length, 'ids are unique kind-hash ids');
    const late = join(OUT, 'research', 'fernhill', 'late-doc');
    await mkdir(late, { recursive: true });
    await writeFile(join(late, 'candidates.json'), JSON.stringify({ source: { id: 'fernhill:doc:late', type: 'brand-doc', brand: 'fernhill', ref: 'late.pdf' }, candidates: [{ kind: 'aaa-first-kind', value: 'sorts before everything', brand: 'fernhill', sources: [{ source: 'fernhill:doc:late' }] }] }));
    const ev2 = await mergeEvidence(OUT);
    const ids2 = new Set(ev2.candidates.map((c) => c.id));
    assert.ok(ev.candidates.every((c) => ids2.has(c.id)) && ev2.candidates.length === ev.candidates.length + 1, 'a late source adds a candidate without renumbering the rest');
    const evPath = join(OUT, 'research', 'evidence.json');
    const legacy = JSON.parse(await readFile(evPath, 'utf8'));
    legacy.candidates.forEach((c, i) => { c.id = `${c.kind}-${String(i + 1).padStart(4, '0')}`; });
    await writeFile(evPath, JSON.stringify(legacy));
    const ev3 = await mergeEvidence(OUT);
    const { redirects } = JSON.parse(await readFile(join(OUT, 'research', 'evidence-redirects.json'), 'utf8'));
    assert.ok(legacy.candidates.every((c, i) => redirects[c.id] === ev3.candidates[i].id), 'old sequential ids redirect to the stable ids');
  });

  await test('sample-image: dominant colors of a page screenshot', async () => {
    const shot = join(OUT, 'research', 'fernhill', `web-${new URL(site.url).host.replace(':', '-')}`, summary.pages[0].screenshot);
    const { results, candidates } = await sampleImages({ brand: 'fernhill', source: 'fernhill:screens', files: [shot], k: 6, root: OUT });
    assert.ok(results[0].colors.length > 0, 'colors sampled');
    assert.ok(candidates.every((c) => c.kind === 'color' && c.sourceType === 'vision'), 'vision color candidates');
    assert.ok(candidates.some((c) => ['#FBF6EE', '#EFE4D2', '#2B1B12'].includes(c.value)), 'a page color is among the samples: ' + candidates.map((c) => c.value).join(' '));
  });
} finally { site.close(); }

// A site that answers with a bot challenge: fail fast with a reason, collect nothing, and let the merge report it.
const wall = await serve(join(ROOT, 'test/bot-wall-site'));
try {
  await test('web: a bot challenge fails fast and collects nothing', async () => {
    const t0 = Date.now();
    const blocked = await collectWeb({ brand: 'fernhill', url: wall.url, pages: 4, root: OUT, log: () => {} });
    assert.equal(blocked.source.status, 'failed', 'a challenge page is a failed source');
    assert.match(blocked.source.reason, /bot challenge/);
    assert.equal(blocked.pages.length, 0, 'no page of the challenge is collected');
    assert.ok(Date.now() - t0 < 30000, 'the collector fails fast');
    const dir = join(OUT, 'research', 'fernhill', `web-${new URL(wall.url).host.replace(':', '-')}`);
    assert.equal(JSON.parse(await readFile(join(dir, 'candidates.json'), 'utf8')).candidates.length, 0, 'no candidates from the challenge page');
    const ev = await mergeEvidence(OUT);
    assert.ok(ev.sources.some((s) => s.status === 'failed' && /bot challenge/.test(s.reason ?? '')), 'evidence.json records the blocked source and why');
  });
} finally { wall.close(); }

// Asset packages: a folder and a zip of made-up official files.
const svg = (fill) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 48" width="240" height="48"><rect width="48" height="48" fill="${fill}"/></svg>\n`;
const png = (w, h) => { const b = Buffer.alloc(33); b.set([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]); b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
// A minimal sfnt with a name table and an OS/2 table (weight class, italic bit).
function font(family, weight = 400, italic = false) {
  const str = Buffer.from(family, 'utf16le').swap16();
  const name = Buffer.alloc(6 + 12 + str.length);
  name.writeUInt16BE(1, 2); name.writeUInt16BE(18, 4);
  name.writeUInt16BE(3, 6); name.writeUInt16BE(1, 8); name.writeUInt16BE(0x409, 10); name.writeUInt16BE(1, 12); name.writeUInt16BE(str.length, 14); name.writeUInt16BE(0, 16);
  str.copy(name, 18);
  const os2 = Buffer.alloc(64);
  os2.writeUInt16BE(weight, 4); os2.writeUInt16BE(italic ? 1 : 0, 62);
  const head = Buffer.alloc(12 + 32);
  head.writeUInt32BE(0x00010000, 0); head.writeUInt16BE(2, 4);
  head.write('OS/2', 12, 'latin1'); head.writeUInt32BE(44, 20); head.writeUInt32BE(os2.length, 24);
  head.write('name', 28, 'latin1'); head.writeUInt32BE(44 + os2.length, 36); head.writeUInt32BE(name.length, 40);
  return Buffer.concat([head, os2, name]);
}
const FILES = {
  'Logos/fernhill-logo-horizontal.svg': svg('#8F4516'),
  'Logos/fernhill-logo-horizontal-RGB.png': png(1200, 240),
  'Logos/fernhill-logo-horizontal-white.svg': svg('#fff'),
  'Logos/2019/fernhill-old-mark.svg': svg('rgb(200, 30, 30)'),
  'Icons/fernhill-app-icon.svg': svg('#2B1B12'),
  'Fonts/Brewline-Bold.otf': font('Brewline', 700),
  'Fonts/Brewline-Italic.ttf': font('Brewline', 400, true),
  'Guidelines/Fernhill Brand Guidelines.pptx': 'not a real deck',
  '__MACOSX/._junk': 'x',
};
await test('assets: folder inventory groups artwork, reads SVG colors, fonts and traits', async () => {
  const root = await researchRoot('collect-assets');
  const pkg = join(root, 'package');
  for (const [rel, data] of Object.entries(FILES)) { await mkdir(join(pkg, rel, '..'), { recursive: true }); await writeFile(join(pkg, rel), data); }
  const r = collectAssets({ root, brand: 'fernhill', path: 'package', n: 0, log: () => {} });
  assert.equal(r.source.status, 'ok', JSON.stringify(r.source));
  const inv = r.inventory;
  const horiz = inv.artworks.find((a) => a.id === 'fernhill-logo-horizontal');
  assert.deepEqual(horiz.formats.sort(), ['png', 'svg'], 'one artwork across formats');
  assert.equal(horiz.guess.orientation, 'horizontal');
  assert.equal(inv.artworks.find((a) => /old-mark/.test(a.id)).guess.status, 'deprecated', 'a dated folder name is a deprecated guess');
  assert.equal(inv.artworks.find((a) => /white/.test(a.id)).guess.on, 'dark');
  const fam = inv.fonts.find((f) => f.family === 'Brewline');
  assert.deepEqual(fam.files.map((f) => [f.weight, f.italic]).sort(), [[400, true], [700, false]], 'font weight and italic read from the file');
  assert.equal(inv.documents.length, 1, 'the deck is listed as a document');
  const colors = JSON.parse(await readFile(join(r.dir, 'candidates.json'), 'utf8')).candidates.filter((c) => c.kind === 'color').map((c) => c.value);
  assert.ok(colors.includes('#8F4516') && colors.includes('#2B1B12'), 'SVG fills become colors');
  assert.ok(!colors.includes('#C81E1E'), 'a deprecated logo color is not a candidate');
});
await test('assets: a zip is unpacked safely and inventoried the same way', async () => {
  const root = await researchRoot('collect-assets-zip');
  const zip = writeZip([...Object.entries(FILES).map(([name, data]) => ({ name, data })), { name: '../escape.svg', data: svg('#000') }]);
  await writeFile(join(root, 'package.zip'), zip);
  const r = collectAssets({ root, brand: 'fernhill', path: 'package.zip', n: 1, log: () => {} });
  assert.equal(r.source.status, 'partial', 'an entry that leaves the archive makes the source partial');
  assert.ok(r.inventory.notes.some((x) => /path leaves the archive/.test(x)));
  assert.ok(r.inventory.artworks.some((a) => a.id === 'fernhill-logo-horizontal'));
});

console.log(`collect.test: ${n} ok`);

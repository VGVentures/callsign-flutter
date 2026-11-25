// Token emitter units: naming, guards, pubspec fonts/assets, contrast report. The byte-for-byte check against the
// reference repo's *.g.dart files lives in scaffold.test.mjs (it needs `dart format`).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emitDart, follow, themed } from '../engine/scripts/tokens/dart.mjs';
import { contrastReport, pubspecWithAssets, fontWeightOf, isItalic } from '../engine/scripts/tokens/build.mjs';
import { dartColor, contrast } from '../engine/scripts/lib/color.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const json = async (p) => JSON.parse(await readFile(join(ROOT, p), 'utf8'));
const fernhill = await json('fixtures/fernhill/tokens.json');
const quay = await json('fixtures/north-quay/tokens.json');
const clone = (o) => structuredClone(o);
let n = 0;
const test = async (name, fn) => {
  try { await fn(); n++; } catch (e) { e.message = `${name}: ${e.message}`; throw e; }
};

await test('colors: #RRGGBB and #RRGGBBAA become Color(0xAARRGGBB)', () => {
  assert.equal(dartColor('#2b1b12'), 'Color(0xFF2B1B12)');
  assert.equal(dartColor('#2B1B1229'), 'Color(0x292B1B12)');
  assert.throws(() => dartColor('red'), /Not a #RRGGBB/);
  assert.equal(contrast('#000000', '#FFFFFF'), 21);
});

await test('refs follow chains to the final leaf, per theme', () => {
  assert.deepEqual(follow(themed(quay, null), '{semantic.color.info}'), { path: 'core.color.harbor.500', value: '#2C6E9B' });
  assert.equal(follow(themed(fernhill, 'dark'), '{semantic.color.surface}').value, '#2B1B12');
  assert.equal(follow(themed(fernhill, null), '{semantic.color.surface}').value, '#FBF6EE');
  const cyc = clone(quay);
  cyc.semantic.color.info.$value = '{semantic.color.warning}';
  cyc.semantic.color.warning.$value = '{semantic.color.info}';
  assert.throws(() => emitDart(cyc, { packageName: 'quay_ui' }), /Reference cycle/);
});

await test('naming: camel case, digit-led keys get a group prefix, steps join their hue', () => {
  const f = emitDart(quay, { packageName: 'quay_ui' });
  assert.match(f['spacing.g.dart'], /final double space2xl;/);
  assert.match(f['radii.g.dart'], /final double radius12;/);
  assert.match(f['border_widths.g.dart'], /final double width3;/);
  assert.match(f['palette.g.dart'], /static const Color fogLight = Color\(0xFFC9D1D8\);/);
  assert.match(f['palette.g.dart'], /static const Color sand50 = /);
  assert.match(f['motion.g.dart'], /final Curve outEasing;/);
  assert.match(f['colors.g.dart'], /onPrimaryContainer: BrandPalette\.harbor800,/);
  assert.match(f['colors.g.dart'], /info: BrandPalette\.harbor500,/, 'a semantic-to-semantic ref ends at the palette');
  assert.match(f['elevation.g.dart'], /color: Color\(0x1F14181C\)/, 'a shadow color ref resolves to its literal');
  assert.match(f['colors.g.dart'], /import 'package:quay_ui\/src\/tokens\/palette\.g\.dart';/);
});

await test('no dark theme: dark equals light', () => {
  const f = emitDart(quay, { packageName: 'quay_ui' })['colors.g.dart'];
  const set = (w) => f.slice(f.indexOf(`static const BrandColors ${w}`)).split(');')[0].split('(').slice(1).join('(');
  assert.equal(set('light'), set('dark'));
});

await test('type roles: only the ones defined, plus a roles map in token order', () => {
  const f = emitDart(quay, { packageName: 'quay_ui' })['typography.g.dart'];
  assert.doesNotMatch(f, /displayLg/);
  assert.match(f, /'display\.md': displayMd,\n\s+'headline\.md': headlineMd,/);
  assert.match(f, /letterSpacing: 0\.4/);
  assert.match(f, /static const String body = 'Quay Sans';/);
  const bad = clone(quay);
  bad.core.font.weight.medium.$value = 550;
  assert.throws(() => emitDart(bad, { packageName: 'quay_ui' }), /fontWeight 550/);
});

await test('guards: reserved words, non-identifiers and field collisions fail with the token path', () => {
  const reserved = clone(quay);
  reserved.core.spacing.default = { $value: 2 };
  assert.throws(() => emitDart(reserved, { packageName: 'quay_ui' }), /core\.spacing: "default" becomes "default", a reserved Dart word/);
  const clash = clone(quay);
  clash.semantic.spacing.md = { $value: '{core.spacing.lg}' };
  assert.throws(() => emitDart(clash, { packageName: 'quay_ui' }), /BrandSpacing: semantic\.spacing\.md → core\.spacing\.lg and core\.spacing\.md both become the field "md"/);
  const odd = clone(quay);
  odd.core.radius['1.5'] = { $value: 2 };
  assert.throws(() => emitDart(odd, { packageName: 'quay_ui' }), /does not make a Dart identifier/);
});

await test('pubspec: fonts and icons are appended under a marker, replaced on rebuild and removed when gone', () => {
  const base = 'name: x\n\ndev_dependencies:\n  a: 1\n';
  const fonts = [{ family: 'Quay Sans', files: ['src/QuaySans-Regular.ttf', 'src/QuaySans-BoldItalic.otf', 'src/QuaySans-SemiBold.ttf'] }, { family: 'Placeholder', files: [] }];
  const once = pubspecWithAssets(base, { fonts, icons: true });
  assert.match(once, /flutter:\n {2}assets:\n {4}- assets\/icons\/\n {2}fonts:\n {4}- family: "Quay Sans"\n/);
  assert.match(once, /- asset: fonts\/QuaySans-BoldItalic\.otf\n {10}weight: 700\n {10}style: italic\n/);
  assert.match(once, /- asset: fonts\/QuaySans-Regular\.ttf\n {8}- asset/, 'regular weight is the default');
  assert.doesNotMatch(once, /Placeholder/);
  assert.equal(pubspecWithAssets(once, { fonts, icons: true }), once, 'idempotent');
  assert.equal(pubspecWithAssets(once, {}), base, 'removed when there is nothing to declare');
  assert.equal(pubspecWithAssets(base, {}), base);
  assert.throws(() => pubspecWithAssets(base + 'flutter:\n  uses-material-design: false\n', { icons: true }), /already has a flutter: section/);
  assert.deepEqual(['X-Thin.ttf', 'X-ExtraLight.ttf', 'X-Light.ttf', 'X.ttf', 'X-Medium.ttf', 'X-SemiBold.ttf', 'X-Bold.ttf', 'X-ExtraBold.ttf', 'X-Black.ttf'].map(fontWeightOf), [100, 200, 300, 400, 500, 600, 700, 800, 900]);
  assert.equal(isItalic('X-LightItalic.ttf'), true);
});

await test('contrast: required text pairs, advisory UI pairs, extra on-* pairs and forbidden rules, per theme', () => {
  const r = contrastReport(fernhill);
  assert.deepEqual(Object.keys(r), ['light', 'dark']);
  const ring = r.dark.find((x) => x.fg === 'focus-ring' && x.bg === 'surface');
  assert.equal(ring.kind, 'advisory');
  assert.equal(ring.pass, false, 'P-07: fernhill dark focus ring is under 3:1');
  assert.ok(r.light.filter((x) => x.kind === 'required').every((x) => x.pass));
  const forbidden = r.light.find((x) => x.kind === 'forbidden');
  assert.equal(forbidden.fg, 'core.color.cream.100');
  const q = contrastReport(quay);
  assert.deepEqual(Object.keys(q), ['light']);
  assert.ok(q.light.some((x) => x.fg === 'on-success' && x.bg === 'success' && x.kind === 'required'));
  assert.ok(q.light.some((x) => x.fg === 'on-primary-container' && x.kind === 'required'));
});

await test('BrandTokens.hasDarkTheme says whether theme.dark exists', () => {
  assert.match(emitDart(fernhill, { packageName: 'fernhill_ui' })['brand_tokens.g.dart'], /static const bool hasDarkTheme = true;/);
  assert.match(emitDart(quay, { packageName: 'quay_ui' })['brand_tokens.g.dart'], /static const bool hasDarkTheme = false;/);
  assert.match(emitDart(quay, { packageName: 'quay_ui' })['tokens.g.dart'], /export 'brand_tokens\.g\.dart';/);
});

await test('D08 requires a text color for success, warning and info', async () => {
  const { validate } = await import('../engine/scripts/lib/schema.mjs');
  const schema = await json('engine/schema/tokens.schema.json');
  const t = clone(quay);
  delete t.semantic.color['on-warning'];
  assert.ok(validate(schema, t).some((e) => /on-warning/.test(e)), 'missing on-warning must fail');
});

console.log(`tokens: ${n} tests passed`);

// Validator and schema checks: the fixture passes; broken configs and token files fail with the right messages.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, checkConfig, checkTokens } from '../engine/scripts/lib/schema.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const json = async (p) => JSON.parse(await readFile(join(ROOT, p), 'utf8'));
const S = { config: await json('engine/schema/brand.config.schema.json'), tokens: await json('engine/schema/tokens.schema.json'), evidence: await json('engine/schema/evidence.schema.json') };
const cfg = await json('fixtures/fernhill/brand.config.json');
const tokens = await json('fixtures/fernhill/tokens.json');
const has = (errs, re) => assert.ok(errs.some((e) => re.test(e)), `expected an error matching ${re}, got:\n  ${errs.join('\n  ')}`);
let n = 0;
const test = async (name, fn) => { await fn(); n++; };

await test('fixture config and tokens are valid', () => {
  assert.deepEqual([...validate(S.config, cfg), ...checkConfig(cfg)], []);
  assert.deepEqual([...validate(S.tokens, tokens), ...checkTokens(tokens)], []);
});

await test('invalid config fixture fails on every planted problem', async () => {
  const errs = validate(S.config, await json('test/fixtures/invalid/brand.config.json'));
  has(errs, /brands\[0\]\.id: must match/);
  has(errs, /packageName: must match/);
  has(errs, /platforms\[1\]: must be one of/);
  has(errs, /darkMode: must be one of/);
  has(errs, /unexpected property "modules"/);
});

await test('checkConfig: one brand per package, no reserved package names', () => {
  const two = { ...cfg, brands: [...cfg.brands, { id: 'other', name: 'Other' }], packageName: 'flutter' };
  const errs = checkConfig(two);
  has(errs, /one brand per package/);
  has(errs, /reserved Dart word/);
});

await test('invalid tokens fixture: missing role and literal in semantic', async () => {
  const errs = validate(S.tokens, await json('test/fixtures/invalid/tokens.json'));
  has(errs, /semantic\.color: missing required "scrim"/);
  has(errs, /semantic\.color\.primary\.\$value: must match/);
});

await test('checkTokens: unresolved refs and literals in theme.dark fail', () => {
  const t = structuredClone(tokens);
  t.semantic.color.surface.$value = '{core.color.cream.999}';
  t.theme.dark.semantic.color.primary.$value = '#B35A1F';
  t.semantic.type.body.md.$value.fontSize = '{core.font.size.17}';
  const errs = checkTokens(t);
  has(errs, /semantic\.color\.surface: reference \{core\.color\.cream\.999\} does not resolve/);
  has(errs, /theme\.dark\.semantic\.color\.primary: must be a .*reference/);
  has(errs, /semantic\.type\.body\.md\.fontSize: reference .* does not resolve/);
});

await test('checkTokens: font weights must be Flutter weights (multiples of 100)', () => {
  const t = structuredClone(tokens);
  t.core.font.weight.bold.$value = 750;
  has(checkTokens(t), /core\.font\.weight\.bold: 750 is not a multiple of 100/);
});

await test('checkTokens: semantic → semantic chains resolve, loops do not', () => {
  const t = structuredClone(tokens);
  t.semantic.color['primary-alias'] = { $value: '{semantic.color.primary}' };
  assert.deepEqual(checkTokens(t), []);
  t.semantic.color.a = { $value: '{semantic.color.b}' };
  t.semantic.color.b = { $value: '{semantic.color.a}' };
  has(checkTokens(t), /semantic\.color\.a: reference .* does not resolve/);
});

await test('foundation contract (D08): missing contract keys fail, extras pass', () => {
  const t = structuredClone(tokens);
  delete t.semantic.state.scrim;
  delete t.semantic.radius.control;
  delete t.semantic['border-width'];
  delete t.semantic.motion.easing;
  delete t.semantic.type.label.md;
  t.semantic.spacing['inset-xl'] = { $value: '{core.spacing.7}' };
  const errs = validate(S.tokens, t);
  has(errs, /semantic\.state: missing required "scrim"/);
  has(errs, /semantic\.radius: missing required "control"/);
  has(errs, /semantic: missing required "border-width"/);
  has(errs, /semantic\.motion: missing required "easing"/);
  has(errs, /semantic\.type\.label: missing required "md"/);
  assert.ok(!errs.some((e) => /inset-xl/.test(e)), 'brand extras are allowed');
});

await test('evidence schema accepts an empty collection', () => {
  assert.deepEqual(validate(S.evidence, { version: 1, collectedAt: '2026-11-24T00:00:00Z', sources: [], candidates: [] }), []);
});

console.log(`schema: ${n} tests passed`);

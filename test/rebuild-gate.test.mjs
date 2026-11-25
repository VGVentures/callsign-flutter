// The M5 gate harness (scripts/rebuild-gate.mjs), tested both ways: the reference repo's own widgets pass every
// reference golden and behavior test, and a one-token change in one widget fails that widget's goldens and no other,
// even when the builder's test setup turns CI goldens off (check restores the template setup).
// Needs Flutter; scripts/test.mjs runs it only without --fast.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reference, check } from '../scripts/rebuild-gate.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'out/test/rebuild-gate');
const quiet = () => {};

test('the reference widgets pass the gate; a wrong radius in the button fails only the button goldens', async () => {
  await reference(OUT, { log: quiet });
  const good = await check(OUT, { log: quiet, work: join(ROOT, 'out/test/rebuild-gate-check') });
  assert.equal(good.ok, true, JSON.stringify(good, null, 2));
  for (const kind of ['goldens', 'behavior']) for (const [f, r] of Object.entries(good[kind])) assert.deepEqual(r.failed, [], `${kind} ${f}`);
  assert.equal(Object.keys(good.goldens).length, 3);

  const button = join(OUT, 'packages/fernhill_ui/lib/src/widgets/atoms/fernhill_button.dart');
  const src = await readFile(button, 'utf8');
  assert.match(src, /theme\.radii\.control/);
  await writeFile(button, src.replace('theme.radii.control', 'theme.radii.container'));
  // A builder that turns CI goldens off in the test setup must not slip through: check restores the template setup.
  const config = join(OUT, 'packages/fernhill_ui/test/flutter_test_config.dart');
  const cfg = await readFile(config, 'utf8');
  assert.match(cfg, /platformGoldensConfig: PlatformGoldensConfig\(enabled: false\),/);
  await writeFile(config, cfg.replace('platformGoldensConfig: PlatformGoldensConfig(enabled: false),', 'platformGoldensConfig: PlatformGoldensConfig(enabled: false),\n      ciGoldensConfig: CiGoldensConfig(enabled: false),'));
  const bad = await check(OUT, { log: quiet, work: join(ROOT, 'out/test/rebuild-gate-check') });
  assert.equal(bad.ok, false);
  assert.ok(bad.goldens['fernhill_button_golden_test.dart'].failed.length > 0, 'button goldens must fail');
  assert.deepEqual(bad.goldens['fernhill_card_golden_test.dart'].failed, []);
  assert.deepEqual(bad.goldens['fernhill_text_field_golden_test.dart'].failed, []);
});

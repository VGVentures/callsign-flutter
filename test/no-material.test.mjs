// The no-Material check passes the fernhill reference repo and catches every planted leak.
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkNoMaterial } from '../engine/scripts/checks/no-material.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let n = 0;
const test = async (name, fn) => { await fn(); n++; };

await test('fernhill reference repo is Material-free', async () => {
  assert.deepEqual(await checkNoMaterial(join(ROOT, 'fixtures/fernhill/expected')), []);
});

await test('planted leaks are all reported, dev_dependencies are allowed', async () => {
  const f = await checkNoMaterial(join(ROOT, 'test/fixtures/material-leak'));
  const has = (re) => assert.ok(f.some((x) => re.test(x)), `expected ${re} in:\n  ${f.join('\n  ')}`);
  has(/leaky\.dart:2: imports package:flutter\/material\.dart/);
  has(/leaky\.dart:3: imports package:material_ui\/material_ui\.dart/);
  has(/pubspec\.yaml: depends on cupertino_ui/);
  has(/pubspec\.yaml: sets uses-material-design/);
  assert.ok(!f.some((x) => /depends on material_ui/.test(x)), 'dev_dependencies are test-only');
  assert.equal(f.length, 4);
});

console.log(`no-material: ${n} tests passed`);

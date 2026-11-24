// callsign-flutter's own test suite. Each milestone appends its steps; M2 adds scaffold + flutter analyze/test per fixture.
// Usage: npm test [-- --fast]  (--fast skips the Flutter steps: pub get, analyze and test of the reference repo)
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
const step = (name, cmd, args, opts = {}) => {
  const t = Date.now();
  try { execFileSync(cmd, args, { cwd: ROOT, stdio: 'pipe', ...opts }); results.push([name, 'ok', Date.now() - t]); }
  catch (e) { results.push([name, 'FAIL', Date.now() - t]); process.stdout.write(String(e.stdout ?? '') + String(e.stderr ?? '')); }
};
const node = process.execPath;
step('schemas and validator', node, ['test/schema.test.mjs']);
step('leak-check', node, ['test/leak-check.test.mjs']);
step('no-material check', node, ['test/no-material.test.mjs']);
// M1: the hand-built fernhill reference repo must analyze and test clean (goldens included).
if (!process.argv.includes('--fast')) {
  const ref = join(ROOT, 'fixtures/fernhill/expected');
  step('reference: pub get', 'flutter', ['pub', 'get'], { cwd: ref });
  step('reference: analyze', 'flutter', ['analyze'], { cwd: ref });
  step('reference: test fernhill_ui', 'flutter', ['test'], { cwd: join(ref, 'packages/fernhill_ui') });
  step('reference: test widgetbook', 'flutter', ['test'], { cwd: join(ref, 'apps/widgetbook') });
}
console.log('\n' + results.map(([n, s, ms]) => `${s === 'ok' ? 'ok  ' : 'FAIL'} ${n.padEnd(30)} ${(ms / 1000).toFixed(1)}s`).join('\n'));
process.exit(results.some((r) => r[1] !== 'ok') ? 1 : 0);

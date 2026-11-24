// callsign-flutter's own test suite. Each milestone appends its steps; M2 adds scaffold + flutter analyze/test per fixture.
// Usage: npm test [-- --fast]  (--fast will skip the slow generated-repo gate once it exists)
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
console.log('\n' + results.map(([n, s, ms]) => `${s === 'ok' ? 'ok  ' : 'FAIL'} ${n.padEnd(26)} ${(ms / 1000).toFixed(1)}s`).join('\n'));
process.exit(results.some((r) => r[1] !== 'ok') ? 1 : 0);

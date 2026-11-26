// callsign-flutter's own test suite. Each milestone appends its steps.
// Usage: npm test [-- --fast]  (--fast skips the Flutter steps: pub get, analyze and test of every repo)
//   M0  schemas and validator, leak-check
//   M1  no-Material check; the hand-built fernhill reference repo analyzes and tests clean (goldens included)
//   M2  token emitter units; every fixture scaffolds (byte-identical to its reference repo when it has one), and each
//       scaffolded repo passes `flutter analyze` and `flutter test` in the package and the Widgetbook app
//   M3  ported collectors (web, assets, sample-image, merge-evidence) on the fernhill site and made-up packages;
//       the component collector on test/challenge-site (the M3 gate). Both need Playwright + Chromium.
//   M4  synthesis (findings, apply-findings, summarize, a11y variants); component specs (schema, checkComponents,
//       fixture specs hold only token refs, summary, review data, apply-review); the two review pages in Playwright.
//   M5  generated docs (gaps backlog, DESIGN.md regions and prose check, generated skill); the rebuild-gate harness
//       (scripts/rebuild-gate.mjs): the reference widgets pass the reference goldens, a one-token change fails them.
//   M6  generated-repo checks (token drift, literals in widgets, barrel imports, spec api vs widget constructors);
//       the visual review data; plugin structure and eval suites; each scaffold builds its Widgetbook for the web.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtures } from '../test/lib/fixtures.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FAST = process.argv.includes('--fast');
const results = [];
const step = (name, cmd, args, opts = {}) => {
  const t = Date.now();
  try { execFileSync(cmd, args, { cwd: ROOT, stdio: 'pipe', ...opts }); results.push([name, 'ok', Date.now() - t]); return true; }
  catch (e) { results.push([name, 'FAIL', Date.now() - t]); process.stdout.write(String(e.stdout ?? '') + String(e.stderr ?? '')); return false; }
};
const node = process.execPath;
step('schemas and validator', node, ['test/schema.test.mjs']);
step('leak-check', node, ['test/leak-check.test.mjs']);
step('no-material check', node, ['test/no-material.test.mjs']);
step('token emitter', node, ['test/tokens.test.mjs']);
step('collectors (web, assets, merge)', node, ['test/collect.test.mjs']);
step('component collector (M3 gate)', node, ['test/components.test.mjs']);
step('synthesize (M4 gate)', node, ['test/synthesize.test.mjs']);
step('component specs (M4 gate)', node, ['test/component-specs.test.mjs']);
step('review pages (findings, components)', node, ['test/review-pages.test.mjs']);
step('generated docs (M5)', node, ['test/docs.test.mjs']);
step('repo checks: drift, api (M6)', node, ['test/checks.test.mjs']);
step('plugin structure and evals (M6)', node, ['test/plugin.test.mjs']);
step('visual review (M6)', node, ['test/visual-review.test.mjs', ...(FAST ? ['--no-render'] : [])]);
const scaffolded = step('scaffold every fixture', node, ['test/scaffold.test.mjs']);

// A Flutter workspace: one pub get and analyze at the root, then the tests of each member.
const flutterRepo = (label, dir, pkg, { web = false } = {}) => {
  if (!step(`${label}: pub get`, 'flutter', ['pub', 'get'], { cwd: dir })) return;
  step(`${label}: analyze`, 'flutter', ['analyze'], { cwd: dir });
  step(`${label}: test ${pkg}`, 'flutter', ['test'], { cwd: join(dir, 'packages', pkg) });
  step(`${label}: test widgetbook`, 'flutter', ['test'], { cwd: join(dir, 'apps/widgetbook') });
  if (web) step(`${label}: widgetbook web build`, 'flutter', ['build', 'web'], { cwd: join(dir, 'apps/widgetbook') });
};
if (!FAST) {
  step('rebuild-gate harness (M5)', node, ['test/rebuild-gate.test.mjs']);
  flutterRepo('reference fernhill', join(ROOT, 'fixtures/fernhill/expected'), 'fernhill_ui');
  if (scaffolded) {
    for (const f of await fixtures()) {
      const pkg = JSON.parse(readFileSync(f.config, 'utf8')).packageName;
      flutterRepo(`scaffold ${f.name}`, f.out, pkg, { web: true });
    }
  }
}
console.log('\n' + results.map(([n, s, ms]) => `${s === 'ok' ? 'ok  ' : 'FAIL'} ${n.padEnd(38)} ${(ms / 1000).toFixed(1)}s`).join('\n'));
process.exit(results.some((r) => r[1] !== 'ok') ? 1 : 0);

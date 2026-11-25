// The M5 gate: component builders rebuild M1's widgets from specs, and the reference goldens must match.
//
//   node scripts/rebuild-gate.mjs prepare --out <dir>       scaffold fernhill with its specs and no widgets (what the
//                                                           builders start from)
//   node scripts/rebuild-gate.mjs check --repo <dir> [--ref <reference repo>]   run the reference repo's tests against
//                                                           the built widgets (default fixtures/fernhill/expected)
//   node scripts/rebuild-gate.mjs reference --out <dir>     scaffold, then copy the reference's authored files in (the
//                                                           harness self-test: everything must pass)
//
// `check` copies <repo> to out/rebuild-gate-check/ (never touching the builders' repo), adds the reference's widget
// tests and its committed CI goldens under packages/<pkg>/test/src/reference_gate/, and runs them without
// --update-goldens. Golden tests are the gate; the reference's behavior tests are reported too, but they find widgets
// by structure (the n-th DecoratedBox), so a different but correct widget tree can fail them.
import { cp, rm, readdir, mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync, spawnSync } from 'node:child_process';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaffold } from './scaffold.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(ROOT, 'fixtures/fernhill');
const REF = join(FIX, 'expected');
const PKG = 'fernhill_ui';
// The reference's authored files: what a builder writes.
export const AUTHORED = [
  `packages/${PKG}/lib/src/widgets`,
  `packages/${PKG}/test/src/widgets`,
  'apps/widgetbook/lib/use_cases/button.dart',
  'apps/widgetbook/lib/use_cases/card.dart',
  'apps/widgetbook/lib/use_cases/text_field.dart',
  'apps/widgetbook/lib/use_cases/use_cases.dart',
];
const SKIP = new Set(['.dart_tool', 'build', 'node_modules', '.flutter-plugins', '.flutter-plugins-dependencies']);

export async function prepare(out, { log = console.log } = {}) {
  await rm(out, { recursive: true, force: true });
  return scaffold({ config: join(FIX, 'brand.config.json'), tokens: join(FIX, 'tokens.json'), components: join(FIX, 'components.json'), out, log });
}

export async function reference(out, opts) {
  await prepare(out, opts);
  for (const rel of AUTHORED) await cp(join(REF, rel), join(out, rel), { recursive: true, force: true });
}

/** Runs `flutter test --reporter json` and returns {file: {passed, failed: [test names]}}. */
function runTests(cwd, paths) {
  const r = spawnSync('flutter', ['test', '--reporter', 'json', ...paths], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const tests = new Map();
  const suites = new Map();
  const files = {};
  for (const line of r.stdout.split('\n')) {
    if (!line.startsWith('{')) continue;
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (e.type === 'suite') suites.set(e.suite.id, basename(e.suite.path));
    if (e.type === 'testStart') tests.set(e.test.id, { name: e.test.name, file: suites.get(e.test.suiteID) ?? null });
    if (e.type === 'testDone' && !e.hidden) {
      const t = tests.get(e.testID);
      if (!t?.file) continue;
      if (t.name.startsWith('loading ')) {
        if (e.result !== 'success') (files[t.file] ??= { passed: 0, failed: [] }).failed.push('compile error');
        continue;
      }
      const f = (files[t.file] ??= { passed: 0, failed: [] });
      if (e.result === 'success') f.passed++; else f.failed.push(t.name);
    }
  }
  return { files, exit: r.status, stderr: r.stderr };
}

export async function check(repo, { log = console.log, work = join(ROOT, 'out/rebuild-gate-check'), ref = REF } = {}) {
  repo = resolve(repo);
  const REF_TESTS = join(resolve(ref), 'packages', PKG, 'test/src/widgets');
  await rm(work, { recursive: true, force: true });
  await cp(repo, work, { recursive: true, filter: (src) => !SKIP.has(basename(src)) });
  // The test setup is template, not the builders': restore it from the reference so a changed alchemist config or
  // helper can't weaken the comparison.
  const refPkg = join(resolve(ref), 'packages', PKG);
  await cp(join(refPkg, 'test/flutter_test_config.dart'), join(work, 'packages', PKG, 'test/flutter_test_config.dart'));
  await rm(join(work, 'packages', PKG, 'test/helpers'), { recursive: true, force: true });
  await cp(join(refPkg, 'test/helpers'), join(work, 'packages', PKG, 'test/helpers'), { recursive: true });
  const gate = join(work, 'packages', PKG, 'test/src/reference_gate');
  await mkdir(join(gate, 'goldens/ci'), { recursive: true });
  const refFiles = (await readdir(REF_TESTS)).filter((f) => f.endsWith('_test.dart'));
  for (const f of refFiles) await cp(join(REF_TESTS, f), join(gate, f));
  for (const f of await readdir(join(REF_TESTS, 'goldens/ci'))) await cp(join(REF_TESTS, 'goldens/ci', f), join(gate, 'goldens/ci', f));
  execFileSync('flutter', ['pub', 'get'], { cwd: work, stdio: 'pipe' });
  const pkgDir = join(work, 'packages', PKG);
  const { files, stderr } = runTests(pkgDir, ['test/src/reference_gate']);
  const result = { goldens: {}, behavior: {}, ok: true };
  for (const f of refFiles) {
    const r = files[f] ?? { passed: 0, failed: ['did not run (compile error?)'] };
    const kind = f.endsWith('_golden_test.dart') ? 'goldens' : 'behavior';
    result[kind][f] = r;
    if (kind === 'goldens' && (r.failed.length || !r.passed)) result.ok = false;
  }
  for (const kind of ['goldens', 'behavior']) {
    for (const [f, r] of Object.entries(result[kind])) log(`${r.failed.length || !r.passed ? 'FAIL' : 'ok  '} ${kind.padEnd(8)} ${f}: ${r.passed} passed${r.failed.length ? `, ${r.failed.length} failed: ${r.failed.join('; ')}` : ''}`);
  }
  if (!result.ok && /Error:/.test(stderr)) log(stderr.split('\n').filter((l) => /Error:/.test(l)).slice(0, 10).join('\n'));
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...a] = process.argv.slice(2);
  const val = (f) => (a.includes(f) ? a[a.indexOf(f) + 1] : undefined);
  try {
    if (cmd === 'prepare' && val('--out')) await prepare(resolve(val('--out')));
    else if (cmd === 'reference' && val('--out')) await reference(resolve(val('--out')));
    else if (cmd === 'check' && val('--repo')) process.exit((await check(val('--repo'), val('--ref') ? { ref: val('--ref') } : {})).ok ? 0 : 1);
    else { console.error('Usage: node scripts/rebuild-gate.mjs prepare|reference --out <dir> | check --repo <dir>'); process.exit(2); }
  } catch (e) {
    console.error(`FAIL rebuild-gate: ${e.message}`);
    process.exit(1);
  }
}

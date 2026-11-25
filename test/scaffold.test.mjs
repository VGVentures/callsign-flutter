// Scaffold every fixture into out/test/<fixture>, then:
//   - with a reference repo (fixtures/<f>/expected): every template file, generated token file and the contrast report
//     is byte-identical to it, every seed exists there, and no template-owned folder there holds extra files;
//   - --update rewrites nothing that is already current and keeps authored (seed) files.
// `flutter pub get/analyze/test` in the scaffolded repos are separate steps in scripts/test.mjs.
// Usage: node test/scaffold.test.mjs [fixture ...]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, readdir, rm, access, mkdir } from 'node:fs/promises';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaffold, bootstrap, sortDirectives, sortPubDependencies, templateVars, render } from '../scripts/scaffold.mjs';
import { fixtures } from './lib/fixtures.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const exists = (p) => access(p).then(() => true, () => false);
let n = 0;
const test = async (name, fn) => {
  try { await fn(); n++; } catch (e) { e.message = `${name}: ${e.message}`; throw e; }
};

async function files(dir, base = dir) {
  const out = [];
  if (!(await exists(dir))) return out;
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (['.dart_tool', 'build', 'node_modules'].includes(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await files(p, base)));
    else out.push(relative(base, p));
  }
  return out;
}
const snapshot = async (dir) => Object.fromEntries(await Promise.all((await files(dir)).filter((f) => !f.endsWith('pubspec.lock')).map(async (f) => [f, await readFile(join(dir, f), 'utf8')])));

await test('sortDirectives sorts each run of imports by URI and keeps wrapped directives whole', () => {
  const src = "import 'package:zed/a.dart';\nimport 'package:flutter/widgets.dart'\n    show Widget;\nimport 'dart:ui';\n\nexport 'src/b.dart';\nexport 'src/a.dart';\n\nvoid main() {}\n";
  assert.equal(sortDirectives(src), "import 'dart:ui';\nimport 'package:flutter/widgets.dart'\n    show Widget;\nimport 'package:zed/a.dart';\n\nexport 'src/a.dart';\nexport 'src/b.dart';\n\nvoid main() {}\n");
});

await test('sortPubDependencies sorts dependency entries with their nested lines', () => {
  const src = 'name: x\ndependencies:\n  zed_ui:\n    path: ../zed\n  flutter:\n    sdk: flutter\n  widgetbook: ^3.0.0\n\ndev_dependencies:\n  b: 1\n  a: 1\nflutter:\n  uses-material-design: true\n';
  assert.equal(sortPubDependencies(src), 'name: x\ndependencies:\n  flutter:\n    sdk: flutter\n  widgetbook: ^3.0.0\n  zed_ui:\n    path: ../zed\n\ndev_dependencies:\n  a: 1\n  b: 1\nflutter:\n  uses-material-design: true\n');
});

await test('templateVars derives Dart-safe names and rejects unsafe ones', async () => {
  const cfg = JSON.parse(await readFile(join(ROOT, 'fixtures/north-quay/brand.config.json'), 'utf8'));
  assert.deepEqual(templateVars(cfg), { package: 'quay_ui', brand: 'north_quay', Brand: 'NorthQuay', brandName: 'North Quay Ferries', workspace: 'north_quay_design_system' });
  assert.throws(() => templateVars({ ...cfg, brands: [{ ...cfg.brands[0], name: 'A "quoted" name' }] }), /may not contain quotes/);
  assert.throws(() => templateVars({ ...cfg, repo: { name: 'quay_ui' } }), /clashes with a workspace package name/);
  assert.throws(() => render('{{nope}}', {}), /Unknown template placeholder \{\{nope\}\}/);
});

await test('--engine-only bootstraps a repo before tokens exist; the full scaffold then keeps research and records', async () => {
  const north = (await fixtures()).find((f) => f.name === 'north-quay');
  const dir = join(ROOT, 'out/test/_bootstrap');
  await rm(dir, { recursive: true, force: true });
  await bootstrap({ config: north.config, out: dir, log: () => {} });
  for (const rel of ['scripts/collect/web.mjs', 'scripts/docs/build.mjs', 'schema/gaps.schema.json', 'package.json', 'brand.config.json', '.forge/state.json', 'docs/build/decisions.md', 'docs/build/process-log.md']) assert.ok(await exists(join(dir, rel)), rel);
  assert.equal(await exists(join(dir, 'packages')), false);
  // Phases 1-3 write here; a bootstrap rerun and the full scaffold keep it.
  await mkdir(join(dir, 'research/x'), { recursive: true });
  await writeFile(join(dir, 'research/x/candidates.json'), '{}');
  await writeFile(join(dir, '.forge/state.json'), '{"version":1,"phases":{"0":{"status":"done"}}}\n');
  await bootstrap({ config: north.config, out: dir, log: () => {} });
  await scaffold({ config: north.config, tokens: north.tokens, out: dir, pubGet: false, log: () => {} });
  assert.ok(await exists(join(dir, 'packages/quay_ui/lib/quay_ui.dart')));
  assert.equal(await readFile(join(dir, 'research/x/candidates.json'), 'utf8'), '{}');
  assert.match(await readFile(join(dir, '.forge/state.json'), 'utf8'), /"done"/);
  // Once the package exists, neither a bootstrap nor a fresh scaffold may write over it.
  await assert.rejects(bootstrap({ config: north.config, out: dir, log: () => {} }), /not a bootstrapped repo/);
  await assert.rejects(scaffold({ config: north.config, tokens: north.tokens, out: dir, pubGet: false, log: () => {} }), /is not empty/);
});

await test('bad inputs fail before anything is written', async () => {
  const [f] = await fixtures();
  const dir = join(ROOT, 'out/test/_rejected');
  await rm(dir, { recursive: true, force: true });
  await mkdir(join(ROOT, 'out/test'), { recursive: true });
  const tokens = JSON.parse(await readFile(f.tokens, 'utf8'));
  tokens.semantic.color.new = { $value: tokens.semantic.color.surface.$value };
  const bad = join(ROOT, 'out/test/_bad-tokens.json');
  await writeFile(bad, JSON.stringify(tokens));
  await assert.rejects(scaffold({ config: f.config, tokens: bad, out: dir, pubGet: false, log: () => {} }), /reserved Dart word/);
  assert.equal(await exists(dir), false);
  const cfg = JSON.parse(await readFile(f.config, 'utf8'));
  cfg.fonts = [{ family: 'Missing', files: ['nowhere/Missing-Regular.ttf'] }];
  const badCfg = join(ROOT, 'out/test/_bad-config.json');
  await writeFile(badCfg, JSON.stringify(cfg));
  await assert.rejects(scaffold({ config: badCfg, tokens: f.tokens, out: dir, pubGet: false, log: () => {} }), /Missing file nowhere\/Missing-Regular\.ttf not found/);
  assert.equal(await exists(dir), false);
  // A component spec whose token ref does not resolve is refused before anything is written.
  const spec = JSON.parse(await readFile(join(ROOT, 'fixtures/fernhill/components.json'), 'utf8'));
  spec.components.button.tokens['container.radius'] = '{semantic.radius.nowhere}';
  const badSpec = join(ROOT, 'out/test/_bad-components.json');
  await writeFile(badSpec, JSON.stringify(spec));
  await assert.rejects(scaffold({ config: f.config, tokens: f.tokens, components: badSpec, out: dir, pubGet: false, log: () => {} }), /components\.json: components\.button\.tokens\.container\.radius: \{semantic\.radius\.nowhere\} does not resolve/);
  assert.equal(await exists(dir), false);
  await rm(bad); await rm(badCfg); await rm(badSpec);
});

const only = process.argv.slice(2);
for (const f of (await fixtures()).filter((x) => !only.length || only.includes(x.name))) {
  await rm(f.out, { recursive: true, force: true });
  const res = await scaffold({ config: f.config, tokens: f.tokens, components: f.components, out: f.out, pubGet: false, log: () => {} });
  const vars = res.vars;

  if (f.components) {
    await test(`${f.name}: component specs land in components/ and the repo's own validate passes`, async () => {
      assert.ok(await exists(join(f.out, 'components/components.json')));
      execFileSync(process.execPath, ['scripts/validate.mjs'], { cwd: f.out, stdio: 'pipe' });
    });
  }

  await test(`${f.name}: scaffold refuses a non-empty directory without --update`, async () => {
    await assert.rejects(scaffold({ config: f.config, tokens: f.tokens, out: f.out, pubGet: false, log: () => {} }), /is not empty/);
  });

  if (f.expected) {
    await test(`${f.name}: template, generated and report files match the reference repo byte for byte`, async () => {
      const owned = [...res.written, ...res.generated, join(f.out, 'tokens/contrast.json')].map((p) => relative(f.out, p));
      const diffs = [];
      for (const rel of owned) {
        const want = join(f.expected, rel);
        if (!(await exists(want))) diffs.push(`missing in reference: ${rel}`);
        else if (!(await readFile(want)).equals(await readFile(join(f.out, rel)))) diffs.push(`differs: ${rel}`);
      }
      for (const p of res.seeded) if (!(await exists(join(f.expected, relative(f.out, p))))) diffs.push(`seed missing in reference: ${relative(f.out, p)}`);
      // A file in a template-owned folder of the reference repo that the template does not make is drift.
      const pkg = `packages/${vars.package}`;
      for (const dir of [`${pkg}/lib/src/theme`, `${pkg}/lib/src/foundation`, `${pkg}/lib/src/tokens`, `${pkg}/test/src/theme`, `${pkg}/test/src/foundation`, `${pkg}/test/helpers`]) {
        for (const rel of await files(join(f.expected, dir))) if (!owned.includes(`${dir}/${rel}`)) diffs.push(`not made by the template: ${dir}/${rel}`);
      }
      assert.deepEqual(diffs, [], `reference repo drift (fix engine/flutter, the emitter, or fixtures/${f.name}/expected):\n  ${diffs.join('\n  ')}`);
    });
  }

  await test(`${f.name}: --update is a no-op on a current repo and keeps authored files`, async () => {
    const seed = res.seeded.find((p) => p.endsWith('widgets.dart'));
    await writeFile(seed, (await readFile(seed, 'utf8')) + '\n// authored change\n');
    const before = await snapshot(f.out);
    await scaffold({ out: f.out, update: true, pubGet: false, log: () => {} });
    const after = await snapshot(f.out);
    const changed = Object.keys({ ...before, ...after }).filter((k) => before[k] !== after[k]);
    assert.deepEqual(changed, []);
    await writeFile(seed, before[relative(f.out, seed)].replace('\n// authored change\n', ''));
  });
}

console.log(`scaffold: ${n} tests passed`);

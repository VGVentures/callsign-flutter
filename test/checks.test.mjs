// M6 checks of a generated repo: token drift, literals in widgets, barrel imports inside lib/ (scripts/checks/drift.mjs)
// and spec ↔ widget constructors (scripts/checks/api.mjs, D39). Scaffolds fernhill with its specs into out/test/_checks,
// adds the M1 reference widgets (which must pass every check), then plants each kind of problem and requires the check
// to name it, and nothing else.
import assert from 'node:assert/strict';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaffold } from '../scripts/scaffold.mjs';
import { checkTokenDrift, checkLiterals, checkBarrelImports, literalFindings, codeOnly } from '../engine/scripts/checks/drift.mjs';
import { checkApi, parseWidget, compareApi } from '../engine/scripts/checks/api.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'out/test/_checks');
const PKG = join(DIR, 'packages/fernhill_ui');
const REF = join(ROOT, 'fixtures/fernhill/expected/packages/fernhill_ui');
let n = 0;
const test = async (name, fn) => { try { await fn(); n++; } catch (e) { throw new Error(`${name}: ${e.message}`, { cause: e }); } };
const edit = async (rel, fn) => { const p = join(DIR, rel); const before = await readFile(p, 'utf8'); await writeFile(p, fn(before)); return () => writeFile(p, before); };

await rm(DIR, { recursive: true, force: true });
await scaffold({ config: join(ROOT, 'fixtures/fernhill/brand.config.json'), tokens: join(ROOT, 'fixtures/fernhill/tokens.json'), components: join(ROOT, 'fixtures/fernhill/components.json'), out: DIR, pubGet: false, log: () => {} });
await cp(join(REF, 'lib/src/widgets'), join(PKG, 'lib/src/widgets'), { recursive: true });
await cp(join(REF, 'test/src/widgets'), join(PKG, 'test/src/widgets'), { recursive: true });
await cp(join(ROOT, 'fixtures/fernhill/expected/apps/widgetbook/lib/use_cases'), join(DIR, 'apps/widgetbook/lib/use_cases'), { recursive: true });

await test('a fresh scaffold with the M1 widgets passes every check', async () => {
  assert.deepEqual(await checkTokenDrift(DIR), []);
  assert.deepEqual(await checkLiterals(DIR), []);
  assert.deepEqual(await checkBarrelImports(DIR), []);
  const api = await checkApi(DIR, { requireAll: true });
  assert.deepEqual(api.findings, []);
  assert.deepEqual(api.checked, ['button', 'text-field', 'card']);
});

await test('tokens: a hand edit, a stray .g.dart, a missing one and a stale contrast report are drift', async () => {
  const undo = await edit('packages/fernhill_ui/lib/src/tokens/radii.g.dart', (s) => s.replace('    md: 8,', '    md: 9,'));
  await writeFile(join(PKG, 'lib/src/tokens/extra.g.dart'), '// stray\n');
  const undoC = await edit('tokens/contrast.json', (s) => s.replace(/"ratio": [\d.]+/, '"ratio": 99'));
  const f = await checkTokenDrift(DIR);
  assert.equal(f.length, 3, f.join('\n'));
  assert.match(f[0], /radii\.g\.dart:\d+: differs from tokens\/tokens\.json/);
  assert.match(f[1], /extra\.g\.dart: not generated/);
  assert.match(f[2], /contrast\.json: differs/);
  await undo(); await undoC(); await rm(join(PKG, 'lib/src/tokens/extra.g.dart'));
  const motion = await readFile(join(PKG, 'lib/src/tokens/motion.g.dart'), 'utf8');
  await rm(join(PKG, 'lib/src/tokens/motion.g.dart'));
  assert.match((await checkTokenDrift(DIR)).join('\n'), /motion\.g\.dart: missing/);
  await writeFile(join(PKG, 'lib/src/tokens/motion.g.dart'), motion);
  assert.deepEqual(await checkTokenDrift(DIR), []);
});

await test('literals: colors, weights, families, curves and numbers in code; not in comments, strings or escaped lines', () => {
  const src = [
    "import 'package:flutter/widgets.dart';",
    '/// Pads by 8 and uses Color(0xFF000000) in a doc comment.',
    'const a = Color(0xFF112233); // 12 in a trailing comment',
    'final b = Color.fromARGB(255, 1, 2, 3);',
    'final c = EdgeInsets.all(8);',
    'final d = TextStyle(fontWeight: FontWeight.w600, fontFamily: x);',
    'final e = Duration(milliseconds: 200);',
    'final f = Curves.easeOut;',
    "final g = '16px 0x12345678 Colors.red';",
    'final h = Offset(0, 1.0) + level2 + list[0];',
    'final i = Colors.red;',
    'final j = rows.take(3); // drift-ok: three preview rows is content, not design',
    'final k = rows.take(4); // drift-ok:',
    'final l = .5 * x + 1e3;',
    '/* block 24 */ final m = 0x00FF00FF;',
  ].join('\n');
  const f = literalFindings(src, 'w.dart');
  const at = (line, re) => assert.ok(f.some((x) => x.startsWith(`w.dart:${line}:`) && re.test(x)), `line ${line} ${re}:\n${f.join('\n')}`);
  at(3, /color literal/);
  at(4, /color literal/); at(4, /raw number 255/); at(4, /raw number 2/); at(4, /raw number 3/);
  at(5, /raw number 8/);
  at(6, /font weight/); at(6, /font family/);
  at(7, /raw number 200/);
  at(8, /easing/);
  at(11, /Material color/);
  at(13, /raw number 4/);
  at(14, /raw number \.5/); at(14, /raw number 1e3/);
  at(15, /hex literal/);
  for (const line of [1, 2, 9, 10, 12]) assert.ok(!f.some((x) => x.startsWith(`w.dart:${line}:`)), `line ${line} should be clean:\n${f.join('\n')}`);
  assert.equal(codeOnly("a('x // y') // z\nb").length, "a('x // y') // z\nb".length);
});

await test('literals: verifier round 1 holes (named weights, short hex, escapes, interpolation)', () => {
  const src = [
    'final a = TextStyle(fontWeight: FontWeight.bold);',
    'final b = c.withAlpha(0x80);',
    'final d = Color(0xFF112233); // drift-ok: not allowed for colors',
    "final e = rows.take(5); final s = '// drift-ok: inside a string';",
    "final f = 'gap \${8}px and \$name';",
    'final g = rows.take(2); // drift-ok: two preview rows',
  ].join('\n');
  const f = literalFindings(src, 'w.dart');
  const at = (line, re) => assert.ok(f.some((x) => x.startsWith(`w.dart:${line}:`) && re.test(x)), `line ${line} ${re}:\n${f.join('\n')}`);
  at(1, /font weight/);
  at(2, /hex literal/);
  at(3, /color literal/);
  at(4, /raw number 5/);
  at(5, /raw number 8/);
  assert.ok(!f.some((x) => x.startsWith('w.dart:6:')), f.join('\n'));
});

await test('literals and imports: planted in the package, each is reported with its file and line', async () => {
  const undo = await edit('packages/fernhill_ui/lib/src/widgets/molecules/fernhill_card.dart', (s) => s.replace('@override\n  Widget build(', 'static const _gap = SizedBox(height: 12);\n\n  @override\n  Widget build('));
  const undoI = await edit('packages/fernhill_ui/lib/src/foundation/icons.dart', (s) => "import 'package:fernhill_ui/fernhill_ui.dart';\n" + s);
  const undoR = await edit('packages/fernhill_ui/lib/src/foundation/focus_ring.dart', (s) => "import '../../fernhill_ui.dart';\n" + s);
  const lit = await checkLiterals(DIR);
  assert.equal(lit.length, 1, lit.join('\n'));
  assert.match(lit[0], /fernhill_card\.dart:\d+: raw number 12/);
  const imp = await checkBarrelImports(DIR);
  assert.deepEqual(imp.map((x) => x.split(':').slice(0, 2).join(':')), ['packages/fernhill_ui/lib/src/foundation/focus_ring.dart:1', 'packages/fernhill_ui/lib/src/foundation/icons.dart:1']);
  await undo(); await undoI(); await undoR();
});

await test('api: order, defaults, types, required flags, missing and extra parameters, super.key and the barrel', async () => {
  const btn = 'packages/fernhill_ui/lib/src/widgets/atoms/fernhill_button.dart';
  const undo = await edit(btn, (s) => s
    .replace('    this.leading,\n    this.trailing,', '    this.trailing,\n    this.leading,')
    .replace('this.size = FernhillButtonSize.medium', 'this.size = FernhillButtonSize.small')
    .replace('required this.label,', 'this.label = \'\',')
    .replace('this.autofocus = false,\n', 'this.autofocus = false,\n    this.dense = false,\n')
    .replace('final bool autofocus;', 'final bool autofocus;\n\n  /// Dense.\n  final bool dense;')
    .replace('final Widget? leading;', 'final Widget leading;'));
  const f = (await checkApi(DIR)).findings.map((x) => x.replace(/^\S+ FernhillButton/, ''));
  for (const re of [/parameter order is .*trailing, leading/, /\.size: default is FernhillButtonSize\.small; the spec's is FernhillButtonSize\.medium/, /\.label: must be required/, /\.label: default is ''; the spec's is none/, /parameter dense is not in the spec's api/, /\.leading: type is Widget; the spec's is Widget\?/]) {
    assert.ok(f.some((x) => re.test(x)), `${re}:\n${f.join('\n')}`);
  }
  assert.equal(f.length, 6, f.join('\n'));
  await undo();
  const undoK = await edit(btn, (s) => s.replace('    this.autofocus = false,\n    super.key,', '    super.key,\n    this.autofocus = false,'));
  assert.match((await checkApi(DIR)).findings.join('\n'), /super\.key must come last/);
  await undoK();
  const undoB = await edit('packages/fernhill_ui/lib/src/widgets/widgets.dart', (s) => s.replace(/export 'molecules\/fernhill_card\.dart';\n/, ''));
  assert.match((await checkApi(DIR)).findings.join('\n'), /fernhill_card\.dart: not exported/);
  await undoB();
});

await test('api: an unbuilt spec is a note, and a finding with --require-all', async () => {
  await rm(join(PKG, 'lib/src/widgets/molecules/fernhill_card.dart'));
  const soft = await checkApi(DIR);
  assert.deepEqual(soft.findings, []);
  assert.match(soft.notBuilt.join('\n'), /card: FernhillCard not found/);
  assert.match((await checkApi(DIR, { requireAll: true })).findings.join('\n'), /card: FernhillCard not found/);
  await cp(join(REF, 'lib/src/widgets/molecules/fernhill_card.dart'), join(PKG, 'lib/src/widgets/molecules/fernhill_card.dart'));
});

await test('api --require-all: a missing golden test, CI golden or use-case is a finding', async () => {
  const golden = join(PKG, 'test/src/widgets/goldens/ci/fernhill_card_states_dark.png');
  const bytes = await readFile(golden);
  await rm(golden);
  await rm(join(PKG, 'test/src/widgets/fernhill_button_golden_test.dart'));
  const undo = await edit('apps/widgetbook/lib/use_cases/use_cases.dart', (s) => s);
  const tf = join(DIR, 'apps/widgetbook/lib/use_cases/text_field.dart');
  const tfSrc = await readFile(tf, 'utf8');
  await writeFile(tf, tfSrc.replaceAll('FernhillTextField', 'SomethingElse'));
  const f = (await checkApi(DIR, { requireAll: true })).findings;
  assert.deepEqual(f.sort(), [
    'button: no golden test test/src/widgets/fernhill_button_golden_test.dart',
    'card: no committed CI golden goldens/ci/fernhill_card_states_dark.png',
    'text-field: no Widgetbook use-case builds FernhillTextField (apps/widgetbook/lib/use_cases)',
  ]);
  await writeFile(golden, bytes); await writeFile(tf, tfSrc); await undo();
  await cp(join(REF, 'test/src/widgets/fernhill_button_golden_test.dart'), join(PKG, 'test/src/widgets/fernhill_button_golden_test.dart'));
  assert.deepEqual((await checkApi(DIR, { requireAll: true })).findings, []);
});

await test('parseWidget reads `const Name({…})` constructors and string defaults (whitespace-normalized, as on both sides of the comparison)', () => {
  const p = parseWidget("class XBox extends StatelessWidget {\n  const XBox({this.label = 'a, b', this.items = const <int>[0, 1], super.key});\n  final String label;\n  final List<int> items;\n}", 'XBox');
  assert.deepEqual(p.params.map((x) => [x.name, x.default ?? null, x.type ?? null]), [['label', "'a,b'", 'String'], ['items', 'const<int>[0,1]', 'List<int>'], ['key', null, null]]);
});

await test('parseWidget: verifier round 1 cases (function types, braces in strings, method locals, typed params, quote styles)', () => {
  const src = codeOnly([
    'class XTile extends StatelessWidget {',
    "  const XTile({required this.onTap, this.sep = '}', this.label = \"a, b\", String? hint = 'h', super.key});",
    '  final void Function()? onTap;',
    '  final String sep;',
    '  final String label;',
    '  final ({int a, String b})? pair;',
    '  @override',
    '  Widget build(BuildContext context) { final int label = 3; return const SizedBox(); }',
    '}',
  ].join('\n'), { keepStrings: true });
  const p = parseWidget(src, 'XTile');
  assert.deepEqual(p.params.map((x) => [x.name, x.type ?? null, x.default ?? null, x.required]), [
    ['onTap', 'void Function()?', null, true],
    ['sep', 'String', "'}'", false],
    ['label', 'String', "'a,b'", false],
    ['hint', 'String?', "'h'", false],
    ['key', null, null, false],
  ]);
  const spec = { api: [
    { name: 'onTap', type: 'void Function()?', required: true },
    { name: 'sep', type: 'String', default: "'}'" },
    { name: 'label', type: 'String', default: "'a, b'" },
    { name: 'hint', type: 'String?', default: "'h'" },
  ] };
  assert.deepEqual(compareApi(spec, p, 'XTile'), []);
});

console.log(`checks: ${n} ok`);

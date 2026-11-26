// Generated docs (engine/scripts/docs/build.mjs): gaps seeding and merging, DESIGN.md regions and prose checks, and
// the generated Claude skill, on a scaffolded fernhill repo (no pub get).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, rm } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaffold } from '../scripts/scaffold.mjs';
import { buildDocs, mergeGaps, fillRegions, proseProblems, dartField } from '../engine/scripts/docs/build.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'out/test/docs');
const FIX = join(ROOT, 'fixtures/fernhill');
const quiet = () => {};
const read = (rel) => readFile(join(OUT, rel), 'utf8');
const SKILL = '.claude/skills/fernhill-flutter-ui';

await rm(OUT, { recursive: true, force: true });
await scaffold({ config: join(FIX, 'brand.config.json'), tokens: join(FIX, 'tokens.json'), components: join(FIX, 'components.json'), out: OUT, pubGet: false, log: quiet });

test('token paths map to D09 Dart fields', () => {
  assert.equal(dartField('semantic.color.on-surface-muted'), 'colors.onSurfaceMuted');
  assert.equal(dartField('semantic.type.label.lg'), 'typography.labelLg');
  assert.equal(dartField('semantic.border-width.focus-ring'), 'borderWidths.focusRing');
  assert.equal(dartField('semantic.motion.state-change'), 'motion.stateChange');
  assert.equal(dartField('semantic.state.disabled'), 'stateLayers.disabled');
});

test('npm run docs writes the backlog, DESIGN.md and the skill; --check then fails only on missing prose', async () => {
  const first = await buildDocs(OUT, { log: quiet });
  assert.equal(first.written.length, 5);
  const gaps = JSON.parse(await read('docs/gaps.json'));
  const keys = gaps.gaps.map((g) => g.key);
  for (const k of ['component:checkbox', 'component:sheet', 'decision:derived:button.destructive', 'foundation:ios-back-swipe', 'foundation:context-menu-l10n', 'asset:font:Lora', 'contrast:dark:focus-ring/surface', 'decision:dark-derived']) assert.ok(keys.includes(k), k);
  assert.equal(gaps.gaps.find((g) => g.key === 'asset:font:Lora').priority, 'high');
  assert.equal(gaps.gaps.find((g) => g.key === 'component:tabs').priority, 'low', 'outside the core set');
  const design = await read('DESIGN.md');
  // The dark column comes from theme.dark, not the light value.
  assert.match(design, /\| `surface` \| #FBF6EE \| #2B1B12 \| `colors.surface` \|/);
  assert.match(design, /\| button \| `FernhillButton` \| atom \| primary, secondary, outline, ghost, destructive \(derived\) \|/);
  assert.match(design, /not built/);
  const comps = await read(`${SKILL}/references/components.md`);
  assert.match(comps, /FernhillButton\(\{\n  required String label,\n  required VoidCallback\? onPressed,\n  FernhillButtonVariant variant = FernhillButtonVariant.primary,/);
  assert.match(comps, /## Not available/);
  assert.match(await read(`${SKILL}/references/tokens.md`), /`semantic.color.on-primary` \| `colors.onPrimary`/);
  assert.match(await read(`${SKILL}/SKILL.md`), /^name: fernhill-flutter-ui$/m);

  const again = await buildDocs(OUT, { log: quiet });
  assert.equal(again.written.length, 0, 'a second run changes nothing');
  const { problems } = await buildDocs(OUT, { check: true, log: quiet });
  assert.ok(problems.length > 0 && problems.every((p) => /has no prose/.test(p)), problems.join('\n'));
});

test('authored prose survives a rebuild, and --check passes once every section has prose', async () => {
  let design = await read('DESIGN.md');
  design = design.replace(/(## \d+\. [^\n]+\n)/g, '$1\nUse the tokens named below; this section explains why.\n');
  await writeFile(join(OUT, 'DESIGN.md'), design);
  let skill = await read(`${SKILL}/SKILL.md`);
  skill = skill.replace('## Composing screens\n', '## Composing screens\n\nUse one primary button per screen.\n');
  await writeFile(join(OUT, `${SKILL}/SKILL.md`), skill);
  // A spec change refreshes the region but keeps the prose.
  const specs = JSON.parse(await read('components/components.json'));
  specs.components.card.description = 'A surface for related content.';
  await writeFile(join(OUT, 'components/components.json'), JSON.stringify(specs, null, 2));
  assert.ok((await buildDocs(OUT, { check: true, log: quiet })).problems.some((p) => /out of date/.test(p)));
  await buildDocs(OUT, { log: quiet });
  assert.match(await read(`${SKILL}/references/components.md`), /A surface for related content\./);
  assert.match(await read('DESIGN.md'), /this section explains why/);
  const { problems } = await buildDocs(OUT, { check: true, log: quiet });
  assert.deepEqual(problems, []);
});

test('--check rejects values and placeholders in prose, and renumbered headings', () => {
  const doc = '## 1. A\n\nUse #8F4516 here.\n\n## 3. B\n\nTBD\n';
  const p = proseProblems(doc, 'DESIGN.md', { headings: ['A', 'B'] });
  assert.ok(p.some((x) => /#8F4516/.test(x)));
  assert.ok(p.some((x) => /placeholder/.test(x)));
  assert.ok(p.some((x) => /headings must be 1, 2/.test(x)));
  assert.deepEqual(proseProblems('## 1. A\n\nFine.\n<!-- generated:a -->\n| #8F4516 |\n<!-- /generated:a -->\n', 'D', { headings: ['A'] }), []);
  assert.throws(() => fillRegions('<!-- generated:a -->\n<!-- /generated:a -->', { a: 'x', b: 'y' }, 'F'), /missing: b/);
});

test('gaps merge: ids stay, authored edits stay, vanished seeds close, authored gaps are kept', () => {
  const seeds = [{ key: 'component:radio', title: 'No radio', type: 'component', priority: 'medium', owner: 'design system team', detail: 'x' }, { key: 'foundation:a', title: 'A', type: 'foundation', priority: 'low', owner: 'design system team', detail: 'y' }];
  const one = mergeGaps(null, seeds);
  assert.deepEqual(one.gaps.map((g) => g.id), ['G-01', 'G-02']);
  one.gaps[0].priority = 'high';
  one.gaps[0].detail = 'sharpened by an author';
  one.gaps.push({ id: 'G-03', title: 'Authored', type: 'decision', priority: 'low', owner: 'design lead', detail: 'z' });
  const two = mergeGaps(one, [seeds[0], { key: 'asset:new', title: 'New', type: 'asset', priority: 'high', owner: 'brand team', detail: 'w' }]);
  assert.equal(two.gaps[0].priority, 'high');
  assert.equal(two.gaps[0].detail, 'sharpened by an author');
  assert.equal(two.gaps.find((g) => g.key === 'foundation:a').status, 'closed');
  assert.ok(two.gaps.find((g) => g.id === 'G-03' && !g.key));
  assert.equal(two.gaps.find((g) => g.key === 'asset:new').id, 'G-04');
  const three = mergeGaps(two, seeds);
  assert.equal(three.gaps.find((g) => g.key === 'foundation:a').status, 'open', 'a cause that comes back reopens its gap');
});

test('the generated skill has a hyphenated name matching its folder and a description that stays valid YAML', async () => {
  const north = join(ROOT, 'fixtures/north-quay');
  const dir = join(ROOT, 'out/test/docs-yaml');
  await rm(dir, { recursive: true, force: true });
  const cfg = JSON.parse(await readFile(join(north, 'brand.config.json'), 'utf8'));
  cfg.brands[0].name = 'Quay: Ferries #1';
  const cfgPath = join(ROOT, 'out/test/docs-yaml.config.json');
  await writeFile(cfgPath, JSON.stringify(cfg));
  await scaffold({ config: cfgPath, tokens: join(north, 'tokens.json'), components: join(north, 'components.json'), out: dir, pubGet: false, log: quiet });
  await buildDocs(dir, { log: quiet });
  const skill = await readFile(join(dir, '.claude/skills/north-quay-flutter-ui/SKILL.md'), 'utf8');
  assert.match(skill, /^name: north-quay-flutter-ui$/m);
  const desc = /^description: (.*)$/m.exec(skill)[1];
  assert.ok(desc.startsWith('"') && desc.endsWith('"'), 'quoted scalar');
  assert.match(JSON.parse(desc), /the Quay: Ferries #1 design system/);
  // Light-only: one value column.
  assert.match(await readFile(join(dir, 'DESIGN.md'), 'utf8'), /\| Role \| Light \| Dart \|/);
});

test('the prose value check catches 3-, 4- and 8-digit hex, rgb() and pixel units', () => {
  for (const v of ['#FFF', '#14181C1F', 'rgb(1, 2, 3)', 'hsla(1, 2%, 3%, 1)', '20 logical pixels', '16 dp', '12px']) {
    assert.ok(proseProblems(`## 1. A\n\nUse ${v} here.\n`, 'D').some((p) => /outside a generated region/.test(p)), v);
  }
  assert.deepEqual(proseProblems('## 1. A\n\nSee issue #12 and use 2 columns.\n', 'D'), []);
});

test('a gaps.json that breaks the schema is refused before anything is written', async () => {
  const p = join(OUT, 'docs/gaps.json');
  const before = await readFile(p, 'utf8');
  const bad = JSON.parse(before);
  bad.gaps[0].priority = 'urgent';
  await writeFile(p, JSON.stringify(bad));
  await assert.rejects(buildDocs(OUT, { log: quiet }), /priority/);
  await writeFile(p, before);
});

// Seed a generated repo at a known phase, for the output evals in evals/output-*. No network and no browser: the
// fernhill fixture's evidence and crops are committed, and the widgets are the M1 reference.
//   built   Phases 0-4 done: fernhill scaffolded with its specs, the M1 widgets, tests, CI goldens and use-cases, the
//           research. Then two planted problems a Phase 5 check must find: a raw number in the card widget
//           (check:drift) and a button spec whose api default no longer matches the widget (check:api).
// Usage: node scripts/eval-seed.mjs built <out dir>   (the out dir may exist; it must not hold a repo yet)
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaffold } from './scaffold.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FX = join(ROOT, 'fixtures/fernhill');
const REF = join(FX, 'expected');
const [phase, outArg] = process.argv.slice(2);
if (phase !== 'built' || !outArg) { console.error('Usage: node scripts/eval-seed.mjs built <out dir>'); process.exit(2); }
const out = resolve(outArg);

// Scaffold into a fresh folder (the scaffold refuses a non-empty one), then move it into place.
const tmp = await mkdtemp(join(tmpdir(), 'callsign-flutter-seed-'));
try {
  await scaffold({ config: join(FX, 'brand.config.json'), tokens: join(FX, 'tokens.json'), components: join(FX, 'components.json'), out: join(tmp, 'repo'), pubGet: false, log: () => {} });
  const repo = join(tmp, 'repo');
  const pkg = join(repo, 'packages/fernhill_ui');
  await cp(join(REF, 'packages/fernhill_ui/lib/src/widgets'), join(pkg, 'lib/src/widgets'), { recursive: true });
  await cp(join(REF, 'packages/fernhill_ui/test/src/widgets'), join(pkg, 'test/src/widgets'), { recursive: true });
  await cp(join(REF, 'apps/widgetbook/lib/use_cases'), join(repo, 'apps/widgetbook/lib/use_cases'), { recursive: true });
  await cp(join(FX, 'research'), join(repo, 'research'), { recursive: true });
  await cp(join(FX, 'evidence.json'), join(repo, 'research/evidence.json'));
  // Planted 1: a raw design value in a widget.
  const card = join(pkg, 'lib/src/widgets/molecules/fernhill_card.dart');
  await writeFile(card, (await readFile(card, 'utf8')) + '\n/// Space between stacked cards.\nconst double fernhillCardStackGap = 12;\n');
  // Planted 2: the spec says expand defaults to true; the widget still defaults it to false.
  const specPath = join(repo, 'components/components.json');
  const spec = JSON.parse(await readFile(specPath, 'utf8'));
  spec.components.button.api.find((p) => p.name === 'expand').default = 'true';
  await writeFile(specPath, JSON.stringify(spec, null, 2) + '\n');
  const state = JSON.parse(await readFile(join(repo, '.forge/state.json'), 'utf8').catch(() => '{"version":1,"phases":{}}'));
  for (const n of ['0', '1', '2', '3', '4']) state.phases[n] = { status: 'done', at: '2026-11-25T00:00:00Z', notes: 'seeded' };
  await writeFile(join(repo, '.forge/state.json'), JSON.stringify(state, null, 2) + '\n');
  for (const e of await readdir(repo)) await cp(join(repo, e), join(out, e), { recursive: true });
} finally {
  await rm(tmp, { recursive: true, force: true });
}
console.log(`seeded ${phase}: ${out}`);

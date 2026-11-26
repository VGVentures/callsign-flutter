// The plugin's own structure: every skill, agent and command has the frontmatter Claude Code reads; every skill
// reference starts with a `Load when:` line (CLAUDE.md); every eval case has a prompt with frontmatter and at least one
// grader, and the negative trigger cases name every skill and the command. `claude plugin validate .` runs when the
// CLI is on PATH.
import assert from 'node:assert/strict';
import { readFile, readdir, access } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const exists = (p) => access(p).then(() => true, () => false);
let n = 0;
const test = async (name, fn) => { try { await fn(); n++; } catch (e) { throw new Error(`${name}: ${e.message}`, { cause: e }); } };
const front = (src) => { const m = /^---\n([\s\S]*?)\n---\n/.exec(src); if (!m) return null; return Object.fromEntries(m[1].split('\n').map((l) => /^([\w-]+):\s*(.*)$/.exec(l)).filter(Boolean).map((x) => [x[1], x[2]])); };
const dirs = async (p) => (await readdir(join(ROOT, p), { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name).sort();
const files = async (p) => (await readdir(join(ROOT, p), { withFileTypes: true }).catch(() => [])).filter((e) => e.isFile()).map((e) => e.name).sort();

const skills = await dirs('skills');
await test('every skill has name (= folder) and description; references start with Load when', async () => {
  for (const s of skills) {
    const fm = front(await readFile(join(ROOT, 'skills', s, 'SKILL.md'), 'utf8'));
    assert.ok(fm, `${s}: no frontmatter`);
    assert.equal(fm.name, s);
    assert.ok((fm.description ?? '').length > 80, `${s}: description too short to trigger on`);
    for (const sub of ['references', 'references/components']) {
      for (const f of (await files(`skills/${s}/${sub}`)).filter((x) => x.endsWith('.md'))) {
        assert.match(await readFile(join(ROOT, 'skills', s, sub, f), 'utf8'), /^> \*\*Load when:\*\*/, `${s}/${sub}/${f}`);
      }
    }
  }
  assert.ok(skills.includes('flutter-verify'));
});

await test('every agent and command has frontmatter; agents name their tools and model', async () => {
  for (const f of (await files('agents')).filter((x) => x.endsWith('.md'))) {
    const fm = front(await readFile(join(ROOT, 'agents', f), 'utf8'));
    assert.ok(fm?.name && fm.description && fm.tools && fm.model, `agents/${f}`);
    assert.equal(fm.name, f.replace(/\.md$/, ''));
  }
  assert.ok((await files('agents')).includes('verifier.md'));
  for (const f of (await files('commands')).filter((x) => x.endsWith('.md'))) assert.ok(front(await readFile(join(ROOT, 'commands', f), 'utf8'))?.description, `commands/${f}`);
});

await test('every eval case has a prompt with frontmatter and graders; negatives name every skill and the command', async () => {
  const cases = (await dirs('evals')).filter((d) => d !== 'results');
  assert.ok(cases.length >= 6);
  for (const c of cases) {
    const fm = front(await readFile(join(ROOT, 'evals', c, 'prompt.md'), 'utf8'));
    assert.ok(fm?.description && fm.tags, `${c}: prompt frontmatter`);
    const graders = (await files(`evals/${c}/graders`)).filter((x) => x.endsWith('.md'));
    assert.ok(graders.length, `${c}: no graders`);
    for (const g of graders) assert.match(await readFile(join(ROOT, 'evals', c, 'graders', g), 'utf8'), /^---\ntype: \w+/, `${c}/${g}`);
    if (await exists(join(ROOT, 'evals', c, 'case.yaml'))) {
      const y = await readFile(join(ROOT, 'evals', c, 'case.yaml'), 'utf8');
      const script = /scaffold_script:\s*(\S+)/.exec(y)?.[1];
      if (script) assert.ok(await exists(join(ROOT, 'evals', c, script)), `${c}: ${script}`);
    }
    if (/negative/.test(fm.tags)) {
      const g = await readFile(join(ROOT, 'evals', c, 'graders', graders[0]), 'utf8');
      for (const name of ['callsign-flutter', ...skills]) assert.ok(g.includes(name), `${c}: negative grader misses ${name}`);
    }
  }
  for (const s of skills.filter((x) => x !== 'flutter-research' && x !== 'flutter-synthesize')) {
    assert.ok(cases.some((c) => c.includes(s.replace('flutter-', ''))), `no trigger case for ${s}`);
  }
});

await test('claude plugin validate passes (when the CLI is installed)', () => {
  try { execFileSync('claude', ['--version'], { stdio: 'pipe' }); } catch { return; }
  const out = execFileSync('claude', ['plugin', 'validate', ROOT], { stdio: 'pipe', encoding: 'utf8' });
  assert.doesNotMatch(out, /\berror\b/i, out);
});

console.log(`plugin: ${n} ok`);

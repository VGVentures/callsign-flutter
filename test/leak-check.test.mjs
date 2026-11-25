// leak-check catches a planted private term, a CSS hex, a Dart color literal and a font name, and passes a clean repo.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, writeFile, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = await mkdtemp(join(tmpdir(), 'leak-check-'));
try {
  execFileSync('git', ['init', '-q'], { cwd: dir });
  await copyFile(join(ROOT, 'leak-check.config.json'), join(dir, 'leak-check.config.json'));
  const run = (env = {}) => spawnSync(process.execPath, [join(ROOT, 'scripts/leak-check.mjs'), '--quiet'], { encoding: 'utf8', env: { ...process.env, LEAK_CHECK_ROOT: dir, CALLSIGN_FLUTTER_LEAK_TERMS: '', ...env } });

  await writeFile(join(dir, 'clean.dart'), "const black = Color(0xFF000000);\n// spacing 16, radius 8\nfinal r = BorderRadius.circular(8);\n");
  let r = run();
  assert.equal(r.status, 0, `clean repo should pass:\n${r.stdout}`);

  const plant = async (file, text, env, re) => {
    await writeFile(join(dir, file), text);
    r = run(env);
    assert.equal(r.status, 1, `${file} should fail`);
    assert.match(r.stdout, re);
    await rm(join(dir, file));
  };
  await plant('a.md', 'Built for Acmecorp.\n', { CALLSIGN_FLUTTER_LEAK_TERMS: 'acmecorp' }, /leak term "acmecorp"/);
  await plant('b.css', '.x { color: #B35A1F; }\n', {}, /hex literal #B35A1F/);
  await plant('c.dart', 'const brand = Color(0xFFB35A1F);\n', {}, /Dart color literal 0xFFB35A1F/);
  await plant('d.md', 'Headings use Montserrat.\n', {}, /font name "Montserrat"/);
  await plant('e.dart', "final r = BorderRadius.circular(4); // Circular Std is banned\n", {}, /font name "Circular"/);

  // Allowed paths keep their literals.
  await writeFile(join(dir, 'e.test.mjs'), "const c = '#B35A1F'; // Montserrat\n");
  r = run();
  assert.equal(r.status, 0, `test files may hold literals:\n${r.stdout}`);
  console.log('leak-check: 7 cases passed');
} finally {
  await rm(dir, { recursive: true, force: true });
}

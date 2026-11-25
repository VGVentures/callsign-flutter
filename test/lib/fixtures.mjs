// Fixture discovery shared by the scaffold test and scripts/test.mjs. A fixture is fixtures/<name>/ with a
// brand.config.json and a tokens.json (or, for a brand with a hand-built reference repo, expected/tokens/tokens.json).
import { readdir, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const exists = (p) => access(p).then(() => true, () => false);

export async function fixtures() {
  const out = [];
  for (const e of (await readdir(join(ROOT, 'fixtures'), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const dir = join(ROOT, 'fixtures', e.name);
    if (!e.isDirectory() || !(await exists(join(dir, 'brand.config.json')))) continue;
    const tokens = (await exists(join(dir, 'tokens.json'))) ? join(dir, 'tokens.json') : join(dir, 'expected/tokens/tokens.json');
    const expected = (await exists(join(dir, 'expected/pubspec.yaml'))) ? join(dir, 'expected') : null;
    out.push({ name: e.name, config: join(dir, 'brand.config.json'), tokens, expected, out: join(ROOT, 'out/test', e.name) });
  }
  return out;
}

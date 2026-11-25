// Fixture discovery shared by the scaffold test and scripts/test.mjs. A fixture is fixtures/<name>/ with a
// brand.config.json and a tokens.json, plus components.json (specs) and expected/ (a hand-built reference repo) when
// the brand has them.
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
    const tokens = join(dir, 'tokens.json');
    const expected = (await exists(join(dir, 'expected/pubspec.yaml'))) ? join(dir, 'expected') : null;
    const components = (await exists(join(dir, 'components.json'))) ? join(dir, 'components.json') : undefined;
    out.push({ name: e.name, config: join(dir, 'brand.config.json'), tokens, components, expected, out: join(ROOT, 'out/test', e.name) });
  }
  return out;
}

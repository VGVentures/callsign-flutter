// A throwaway generated-repo root for the collector tests: brand.config.json plus the engine's schema/ copy, which is
// all the collectors and merge-evidence.mjs read. Faster than a full scaffold (no Flutter, no dart format).
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

/** Fresh out/test/<name>/ with fernhill's config (urls replaced) and schema/. Returns its path. */
export async function researchRoot(name, { urls = [], edit = (c) => c } = {}) {
  const dir = join(ROOT, 'out/test', name);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const cfg = JSON.parse(await readFile(join(ROOT, 'fixtures/fernhill/brand.config.json'), 'utf8'));
  cfg.brands[0].urls = urls;
  cfg.$schema = 'schema/brand.config.schema.json';
  await writeFile(join(dir, 'brand.config.json'), JSON.stringify(edit(cfg), null, 2) + '\n');
  await cp(join(ROOT, 'engine/schema'), join(dir, 'schema'), { recursive: true });
  return dir;
}

// Validate this generated repo's inputs against the schemas in schema/: brand.config.json, tokens/tokens.json,
// and (when present) research/evidence.json. Exit 1 on any error.
// Usage: node scripts/validate.mjs [--root <repo>]
import { readFile, access } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, checkConfig, checkTokens, checkEvidence } from './lib/schema.mjs';
import { loadRedirects, resolveId } from './lib/evidence.mjs';

const a = process.argv.slice(2);
const ROOT = resolve(a.includes('--root') ? a[a.indexOf('--root') + 1] : join(dirname(fileURLToPath(import.meta.url)), '..'));
const exists = (p) => access(p).then(() => true, () => false);
const json = async (p) => JSON.parse(await readFile(p, 'utf8'));
const targets = [
  ['brand.config.json', 'brand.config.schema.json', true, checkConfig],
  ['tokens/tokens.json', 'tokens.schema.json', true, checkTokens],
  ['research/evidence.json', 'evidence.schema.json', false, checkEvidence],
];
let bad = 0;
for (const [file, schemaFile, required, extra] of targets) {
  const p = join(ROOT, file);
  if (!(await exists(p))) { if (required) { console.log(`FAIL ${file}: missing`); bad++; } continue; }
  const data = await json(p);
  const schema = await json(join(ROOT, 'schema', schemaFile));
  const errs = validate(schema, data);
  if (!errs.length && extra) errs.push(...extra(data, schema));
  if (file === 'tokens/tokens.json' && !errs.length && (await exists(join(ROOT, 'brand.config.json')))) {
    const id = (await json(join(ROOT, 'brand.config.json'))).brands[0].id;
    if (data.$extensions.forge.brand !== id) errs.push(`$extensions.forge.brand: "${data.$extensions.forge.brand}" is not the brand in brand.config.json ("${id}")`);
  }
  if (errs.length) { bad++; console.log(`FAIL ${file}`); errs.forEach((e) => console.log('  ' + e)); } else console.log(`ok   ${file}`);
}
// Citations: every evidence id a token cites should resolve, directly or through research/evidence-redirects.json.
// A warning, not a failure: a stale citation loses the "why", it does not break the build.
if ((await exists(join(ROOT, 'research/evidence.json'))) && (await exists(join(ROOT, 'tokens/tokens.json')))) {
  const ids = new Set(((await json(join(ROOT, 'research/evidence.json'))).candidates ?? []).map((c) => c.id));
  const redirects = await loadRedirects(ROOT);
  const cite = (await json(join(ROOT, 'tokens/tokens.json'))).$extensions?.forge?.evidence ?? {};
  const stale = Object.entries(cite).flatMap(([path, list]) => (Array.isArray(list) ? list : []).filter((id) => !ids.has(resolveId(id, redirects))).map((id) => `${path} cites ${id}`));
  if (stale.length) { console.log(`warn tokens/tokens.json: ${stale.length} evidence citation(s) do not resolve`); stale.slice(0, 10).forEach((e) => console.log('  ' + e)); }
}
process.exit(bad ? 1 : 0);

// Validate every fixture against the engine schemas (plus the cross-field checks).
// Usage: node scripts/validate.mjs [file ...]   (no args = all fixtures)
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, checkConfig, checkTokens, checkEvidence } from '../engine/scripts/lib/schema.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const schema = async (n) => JSON.parse(await readFile(join(ROOT, 'engine/schema', `${n}.schema.json`), 'utf8'));
const SCHEMAS = { 'brand.config.json': await schema('brand.config'), 'evidence.json': await schema('evidence'), 'tokens.json': await schema('tokens') };
const EXTRA = { 'brand.config.json': checkConfig, 'tokens.json': checkTokens, 'evidence.json': (d) => checkEvidence(d, SCHEMAS['evidence.json']) };

// Flutter build output and tool caches inside fixture repos never hold fixture JSON.
const SKIP = new Set(['.dart_tool', 'build', 'node_modules', 'web']);
async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory() && SKIP.has(e.name)) continue;
    if (e.isDirectory()) out.push(...(await walk(p)));
    else if (SCHEMAS[e.name]) out.push(p);
  }
  return out;
}

const files = process.argv.slice(2).length ? process.argv.slice(2) : await walk(join(ROOT, 'fixtures'));
if (!files.length) { console.log('No files to validate.'); process.exit(1); }
let bad = 0;
for (const f of files) {
  const data = JSON.parse(await readFile(f, 'utf8'));
  const name = basename(f);
  const errs = validate(SCHEMAS[name], data);
  if (!errs.length && EXTRA[name]) errs.push(...EXTRA[name](data));
  const rel = f.replace(ROOT + '/', '');
  if (errs.length) { bad++; console.log(`FAIL ${rel}`); for (const e of errs) console.log(`  ${e}`); }
  else console.log(`ok   ${rel}`);
}
process.exit(bad ? 1 : 0);

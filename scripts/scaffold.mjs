// Scaffold (or update) a generated Flutter design-system monorepo from the engine template, a config and tokens.
//
//   node scripts/scaffold.mjs --config <brand.config.json> --tokens <tokens.json> [--components <components.json>] --out <dir>
//                             [--update] [--no-pub-get]
//
// Writes, in order:
//   1. engine/flutter/template/**  rendered with the brand's names. Template-owned: always (re)written; never hand-edit.
//   2. engine/flutter/seed/**      rendered once, only when missing. Authored afterwards (widget barrel, Widgetbook
//                                  component lists, package README).
//   3. scripts/ and schema/        the engine (Node), so the repo runs without the plugin: npm run tokens|validate|verify.
//   4. brand.config.json, tokens/tokens.json, components/components.json (optional)  inputs. Written on a fresh
//                                  scaffold; on --update only when passed.
//   5. packages/<pkg>/fonts/       the brand font files named in brand.config.json, copied (never recreated).
//   6. generated token Dart, pubspec font entries and tokens/contrast.json (npm run tokens), then `dart format`.
//   7. `flutter pub get` at the workspace root (skip with --no-pub-get).
// No `very_good create`: the template already holds every file it would make that the repo keeps (D14).
// --update refuses a directory without packages/<pkg>; a fresh scaffold refuses a non-empty directory.
import { readFile, writeFile, mkdir, cp, access, readdir, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname, resolve, relative, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, checkConfig, checkTokens, checkComponents } from '../engine/scripts/lib/schema.mjs';
import { buildTokens } from '../engine/scripts/tokens/build.mjs';
import { emitDart } from '../engine/scripts/tokens/dart.mjs';

const TOOL = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = join(TOOL, 'engine');
const exists = (p) => access(p).then(() => true, () => false);
const json = async (p) => JSON.parse(await readFile(p, 'utf8'));
const TEXT = /\.(dart|ya?ml|json|md|html|txt|gitignore|metadata)$|(^|\/)\.(gitignore|metadata)$/;

async function walk(dir, base = dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.name === '.DS_Store') continue;
    if (e.isDirectory()) out.push(...(await walk(p, base)));
    else out.push(relative(base, p));
  }
  return out.sort();
}

const pascal = (s) => s.split(/[-_]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const snake = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

// The placeholder values. Every one is checked so it is safe in Dart identifiers, YAML and doc comments.
export function templateVars(config) {
  const brand = config.brands[0];
  const vars = {
    package: config.packageName,
    brand: snake(brand.id),
    Brand: pascal(brand.id),
    brandName: brand.name,
    workspace: snake(config.repo.name),
  };
  const bad = [];
  for (const k of ['package', 'brand', 'workspace']) if (!/^[a-z][a-z0-9_]*$/.test(vars[k])) bad.push(`${k} "${vars[k]}" is not a Dart package name`);
  if (!/^[A-Z][A-Za-z0-9]*$/.test(vars.Brand)) bad.push(`brand id "${brand.id}" does not make a Dart class prefix`);
  if (/["\\\n\r{}]/.test(vars.brandName)) bad.push(`brand name ${JSON.stringify(vars.brandName)} may not contain quotes, backslashes, braces or newlines`);
  if (vars.workspace === vars.package || vars.workspace === `${vars.brand}_widgetbook`) bad.push(`repo.name "${config.repo.name}" clashes with a workspace package name`);
  if (bad.length) throw new Error('brand.config.json:\n  ' + bad.join('\n  '));
  return vars;
}

export const render = (s, vars) => s.replace(/\{\{(\w+)\}\}/g, (m, k) => {
  if (!(k in vars)) throw new Error(`Unknown template placeholder ${m}`);
  return vars[k];
});

// directives_ordering: package names change with the brand, so re-sort each run of consecutive import (or export)
// directives by URI after rendering. A directive may span lines (a wrapped `show`); `dart format` reflows it later.
export function sortDirectives(src) {
  const lines = src.split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const kind = /^(import|export) '/.exec(lines[i])?.[1];
    if (!kind) { out.push(lines[i++]); continue; }
    const run = [];
    while (i < lines.length && lines[i].startsWith(`${kind} '`)) {
      const stmt = [lines[i]];
      while (!stmt.at(-1).trimEnd().endsWith(';')) stmt.push(lines[++i]);
      i++;
      run.push(stmt);
    }
    const uri = (s) => /'([^']+)'/.exec(s[0])[1];
    const rank = (u) => (u.startsWith('dart:') ? 0 : u.startsWith('package:') ? 1 : 2);
    run.sort((a, b) => rank(uri(a)) - rank(uri(b)) || (uri(a) < uri(b) ? -1 : uri(a) > uri(b) ? 1 : 0));
    for (const s of run) out.push(...s);
  }
  return out.join('\n');
}

// sort_pub_dependencies: same reason. Sorts the entries (a 2-space key plus its deeper lines) of the top-level
// dependencies and dev_dependencies blocks of a pubspec.
export function sortPubDependencies(src) {
  const lines = src.split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    out.push(lines[i]);
    if (!/^(dependencies|dev_dependencies):\s*$/.test(lines[i++])) continue;
    const entries = [];
    while (i < lines.length && /^ {2}[^\s#]/.test(lines[i])) {
      const e = [lines[i++]];
      while (i < lines.length && /^ {3,}\S/.test(lines[i])) e.push(lines[i++]);
      entries.push(e);
    }
    const key = (e) => e[0].trim().split(':')[0];
    entries.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
    for (const e of entries) out.push(...e);
  }
  return out.join('\n');
}

async function writeRendered(src, dest, vars) {
  await mkdir(dirname(dest), { recursive: true });
  if (!TEXT.test(basename(src)) && !TEXT.test(src)) return copyFile(src, dest);
  let text = render(await readFile(src, 'utf8'), vars);
  if (dest.endsWith('.dart')) text = sortDirectives(text);
  if (basename(dest) === 'pubspec.yaml') text = sortPubDependencies(text);
  await writeFile(dest, text);
}

function checkInputs(config, tokens, configSchema, tokensSchema) {
  const errs = [
    ...validate(configSchema, config).map((e) => `brand.config.json: ${e}`),
    ...validate(tokensSchema, tokens).map((e) => `tokens.json: ${e}`),
  ];
  if (!errs.length) errs.push(...checkConfig(config).map((e) => `brand.config.json: ${e}`), ...checkTokens(tokens).map((e) => `tokens.json: ${e}`));
  if (!errs.length && tokens.$extensions.forge.brand !== config.brands[0].id) errs.push(`tokens.json: $extensions.forge.brand "${tokens.$extensions.forge.brand}" is not the brand in brand.config.json ("${config.brands[0].id}")`);
  if (errs.length) throw new Error('invalid inputs:\n  ' + errs.join('\n  '));
}

const GENERATED_PACKAGE_JSON = (vars) => ({
  name: vars.workspace.replace(/_/g, '-'),
  version: '0.1.0',
  private: true,
  type: 'module',
  description: `${vars.brandName} design system: Flutter packages plus the callsign-flutter engine scripts.`,
  engines: { node: '>=20' },
  scripts: {
    tokens: 'node scripts/tokens/build.mjs',
    validate: 'node scripts/validate.mjs',
    'check:no-material': 'node scripts/checks/no-material.mjs',
    verify: 'npm run validate && npm run tokens -- --strict && npm run check:no-material && flutter analyze && (cd packages/' + vars.package + ' && flutter test) && (cd apps/widgetbook && flutter test)',
    preflight: 'node scripts/preflight.mjs',
    'collect:web': 'node scripts/collect/web.mjs',
    'collect:components': 'node scripts/collect/components.mjs',
    'collect:assets': 'node scripts/collect/assets.mjs',
    'collect:merge': 'node scripts/collect/merge-evidence.mjs',
    'synthesize:summary': 'node scripts/synthesize/summarize.mjs',
    'synthesize:findings': 'node scripts/synthesize/findings.mjs',
    'components:summary': 'node scripts/components/summarize.mjs',
    'components:review': 'node scripts/components/review.mjs',
  },
  // The collectors' only dependency (CLAUDE.md: zero runtime dependencies except Playwright). Optional: without it,
  // web sources fail with an install hint and every other step still runs.
  devDependencies: { playwright: '^1.65.1' },
});

export async function scaffold({ config: configPath, tokens: tokensPath, components: componentsPath, out, update = false, pubGet = true, log = console.log }) {
  out = resolve(out);
  const configSrc = configPath ? resolve(configPath) : join(out, 'brand.config.json');
  const tokensSrc = tokensPath ? resolve(tokensPath) : join(out, 'tokens/tokens.json');
  const config = await json(configSrc);
  const tokens = await json(tokensSrc);
  checkInputs(config, tokens, await json(join(ENGINE, 'schema/brand.config.schema.json')), await json(join(ENGINE, 'schema/tokens.schema.json')));
  // Component specs are checked against these tokens (refs resolve); evidence citations are checked later by validate.
  const components = componentsPath ? await json(resolve(componentsPath)) : null;
  if (components) {
    const errs = [...validate(await json(join(ENGINE, 'schema/component.schema.json')), components)];
    if (!errs.length) errs.push(...checkComponents(components, tokens).errors);
    if (errs.length) throw new Error('invalid inputs:\n  ' + errs.map((e) => `components.json: ${e}`).join('\n  '));
  }
  const vars = templateVars(config);
  // Everything that can reject the inputs runs before the first write, so a failed scaffold leaves no partial repo.
  emitDart(tokens, { packageName: vars.package });
  const fontsDir = join(out, 'packages', vars.package, 'fonts');
  const fontFiles = [];
  for (const f of config.fonts ?? []) {
    for (const file of f.files ?? []) {
      const src = resolve(dirname(configSrc), file);
      if (resolve(join(fontsDir, basename(file))) === src) continue;
      if (!(await exists(src))) throw new Error(`fonts: ${f.family} file ${file} not found (looked in ${src})`);
      fontFiles.push(src);
    }
  }

  if (update) {
    if (!(await exists(join(out, 'packages', vars.package)))) throw new Error(`--update: ${out} has no packages/${vars.package}; scaffold it first`);
  } else if ((await exists(out)) && (await readdir(out)).length) {
    throw new Error(`${out} is not empty. Use --update to refresh template and generated files in an existing repo.`);
  }

  // 1-2. template (always) and seeds (once)
  const written = [];
  for (const rel of await walk(join(ENGINE, 'flutter/template'))) {
    const dest = join(out, render(rel, vars));
    await writeRendered(join(ENGINE, 'flutter/template', rel), dest, vars);
    written.push(dest);
  }
  const seeded = [];
  for (const rel of await walk(join(ENGINE, 'flutter/seed'))) {
    const dest = join(out, render(rel, vars));
    if (await exists(dest)) continue;
    await writeRendered(join(ENGINE, 'flutter/seed', rel), dest, vars);
    seeded.push(dest);
  }

  // 3. engine
  await cp(join(ENGINE, 'scripts'), join(out, 'scripts'), { recursive: true });
  await cp(join(ENGINE, 'schema'), join(out, 'schema'), { recursive: true });
  await writeFile(join(out, 'package.json'), JSON.stringify(GENERATED_PACKAGE_JSON(vars), null, 2) + '\n');

  // 4. inputs, with $schema pointing at the repo's own schema copy
  if (!update || configPath) await writeFile(join(out, 'brand.config.json'), JSON.stringify({ ...config, $schema: 'schema/brand.config.schema.json' }, null, 2) + '\n');
  if (!update || tokensPath) {
    await mkdir(join(out, 'tokens'), { recursive: true });
    await writeFile(join(out, 'tokens/tokens.json'), JSON.stringify({ ...tokens, $schema: '../schema/tokens.schema.json' }, null, 2) + '\n');
  }
  if (components) {
    await mkdir(join(out, 'components'), { recursive: true });
    await writeFile(join(out, 'components/components.json'), JSON.stringify({ ...components, $schema: '../schema/component.schema.json' }, null, 2) + '\n');
  }

  // 5. font files, resolved against the config file's folder (checked above)
  if (fontFiles.length) await mkdir(fontsDir, { recursive: true });
  for (const src of fontFiles) await copyFile(src, join(fontsDir, basename(src)));

  // 6. tokens, then format every Dart file the scaffold wrote (template line breaks depend on name lengths)
  const built = await buildTokens(out, { log });
  const dart = [...written, ...seeded].filter((p) => p.endsWith('.dart'));
  execFileSync('dart', ['format', '--output=write', ...dart], { cwd: out, stdio: 'pipe' });

  // 7. dependencies
  if (pubGet) execFileSync('flutter', ['pub', 'get'], { cwd: out, stdio: 'pipe' });

  log(`ok   scaffold: ${relative(process.cwd(), out) || '.'} (${written.length} template files, ${seeded.length} seeded, ${built.files.length} generated)`);
  return { out, vars, written, seeded, generated: built.files.map((f) => join(out, 'packages', vars.package, 'lib/src/tokens', f)) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const val = (f) => (a.includes(f) ? a[a.indexOf(f) + 1] : undefined);
  if (!val('--out') || (!a.includes('--update') && (!val('--config') || !val('--tokens')))) {
    console.error('Usage: node scripts/scaffold.mjs --config <brand.config.json> --tokens <tokens.json> [--components <components.json>] --out <dir> [--update] [--no-pub-get]');
    process.exit(2);
  }
  try {
    await scaffold({ config: val('--config'), tokens: val('--tokens'), components: val('--components'), out: val('--out'), update: a.includes('--update'), pubGet: !a.includes('--no-pub-get') });
  } catch (e) {
    console.error(`FAIL scaffold: ${e.message}`);
    process.exit(1);
  }
}

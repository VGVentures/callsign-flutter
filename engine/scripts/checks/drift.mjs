// Drift checks for a generated repo. Exit 1 on any finding.
//   tokens     packages/<pkg>/lib/src/tokens/*.g.dart and tokens/contrast.json are exactly what `npm run tokens` makes
//              from tokens/tokens.json (a hand edit, a stale file or an extra .g.dart is drift). Run it before
//              `npm run tokens`, which would silently overwrite the evidence.
//   literals   authored widget code (packages/<pkg>/lib/src/widgets/**) holds no design values: no color literals
//              (Color(…), any 0x… hex, Colors.), no FontWeight.wN/bold/normal, no fontFamily, no Curves.*, no number
//              other than 0 and 1 (string interpolations included). Widgets read BrandTheme.of(context). A line that
//              needs a number that is not a design value (maxLines: 2, a list index) ends with a real comment
//              `// drift-ok: <reason>`; it excuses numbers only, never colors, weights or curves.
//   imports    no file under packages/<pkg>/lib imports the package's own barrel (by package: or relative URI):
//              import the defining file under src/ instead (a barrel import inside lib/ makes the library import itself).
// Usage: node scripts/checks/drift.mjs [--root <repo>] [--only tokens,literals,imports]
import { readFile, readdir, access, mkdir, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emitDart } from '../tokens/dart.mjs';
import { contrastReport } from '../tokens/build.mjs';

const exists = (p) => access(p).then(() => true, () => false);
async function dartFiles(dir) {
  if (!(await exists(dir))) return [];
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await dartFiles(p)));
    else if (e.name.endsWith('.dart')) out.push(p);
  }
  return out.sort();
}

// ---- tokens

export async function checkTokenDrift(root, { format = true } = {}) {
  const findings = [];
  const T = JSON.parse(await readFile(join(root, 'tokens/tokens.json'), 'utf8'));
  const { packageName: pkg } = JSON.parse(await readFile(join(root, 'brand.config.json'), 'utf8'));
  const pkgDir = join(root, 'packages', pkg);
  const dir = join(pkgDir, 'lib/src/tokens');
  const want = emitDart(T, { packageName: pkg });
  // Format inside the package so `dart format` uses the package's language version, as build.mjs does.
  const tmp = join(pkgDir, '.dart_tool/callsign-drift');
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  try {
    for (const [f, src] of Object.entries(want)) await writeFile(join(tmp, f), src);
    if (format) execFileSync('dart', ['format', '--output=write', ...Object.keys(want).map((f) => join(tmp, f))], { cwd: pkgDir, stdio: 'pipe' });
    const have = (await exists(dir)) ? (await readdir(dir)).filter((f) => f.endsWith('.g.dart')) : [];
    for (const f of Object.keys(want)) {
      const rel = relative(root, join(dir, f));
      if (!have.includes(f)) { findings.push(`${rel}: missing (run npm run tokens)`); continue; }
      const [a, b] = [await readFile(join(dir, f), 'utf8'), await readFile(join(tmp, f), 'utf8')];
      if (a !== b) {
        const al = a.split('\n'), bl = b.split('\n');
        const i = al.findIndex((l, k) => l !== bl[k]);
        findings.push(`${rel}:${i + 1}: differs from tokens/tokens.json (generated files are never edited by hand; change tokens.json and run npm run tokens)`);
      }
    }
    for (const f of have) if (!want[f]) findings.push(`${relative(root, join(dir, f))}: not generated from tokens/tokens.json`);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
  const contrastPath = join(root, 'tokens/contrast.json');
  if (!(await exists(contrastPath))) findings.push('tokens/contrast.json: missing (run npm run tokens)');
  else {
    const have = JSON.parse(await readFile(contrastPath, 'utf8')).themes;
    if (JSON.stringify(have) !== JSON.stringify(contrastReport(T))) findings.push('tokens/contrast.json: differs from tokens/tokens.json (run npm run tokens)');
  }
  return findings;
}

// ---- literals

// Blanks comments and (unless keepStrings) string contents, keeping offsets and line breaks, so patterns only see code.
// Interpolations (`${…}`) inside non-raw strings stay code: a number there is still a number.
export function codeOnly(src, { keepStrings = false } = {}) {
  let out = '';
  for (let i = 0; i < src.length;) {
    const two = src.slice(i, i + 2);
    if (two === '//') { const j = src.indexOf('\n', i); const end = j < 0 ? src.length : j; out += ' '.repeat(end - i); i = end; continue; }
    if (two === '/*') { const j = src.indexOf('*/', i + 2); const end = j < 0 ? src.length : j + 2; out += src.slice(i, end).replace(/[^\n]/g, ' '); i = end; continue; }
    const c = src[i];
    if (c === "'" || c === '"') {
      const triple = src.slice(i, i + 3) === c.repeat(3);
      const q = triple ? c.repeat(3) : c;
      const raw = src[i - 1] === 'r';
      out += q;
      let j = i + q.length;
      while (j < src.length && src.slice(j, j + q.length) !== q && (triple || src[j] !== '\n')) {
        if (!raw && src[j] === '\\') { out += keepStrings ? src.slice(j, j + 2) : '  '.slice(0, src.slice(j, j + 2).length); j += 2; continue; }
        if (!raw && src.slice(j, j + 2) === '${') {
          let depth = 1, k = j + 2;
          for (; k < src.length && depth; k++) { if (src[k] === '{') depth++; else if (src[k] === '}') depth--; }
          out += '${' + codeOnly(src.slice(j + 2, k - 1), { keepStrings }) + '}';
          j = k;
          continue;
        }
        out += keepStrings || src[j] === '\n' ? src[j] : ' ';
        j++;
      }
      if (j < src.length) out += q;
      i = Math.min(src.length, j + q.length);
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

const LITERAL_RULES = [
  [/\bColor\s*(?:\.\s*from\w*\s*)?\(/g, 'color literal (read a color from BrandTheme.of(context).colors)'],
  [/(?<![\w.])0x[0-9a-fA-F]+\b/g, 'hex literal (a color or alpha: read it from BrandTheme.of(context))'],
  [/\bColors\s*\./g, 'Material color constant'],
  [/\bFontWeight\s*\.\s*(?:w\d00|bold|normal)\b/g, 'font weight literal (use a type role from BrandTheme.of(context).typography)'],
  [/\bfontFamily\s*:/g, 'font family literal (use a type role from BrandTheme.of(context).typography)'],
  [/\bCurves\s*\.\s*\w+/g, 'easing literal (use BrandTheme.of(context).motion)'],
  [/(?<![\w.$])(?:\d+\.\d*|\.\d+|\d+)(?:e[+-]?\d+)?(?![\w.])/gi, null],
];
const ALLOWED_NUMBERS = new Set(['0', '1', '0.0', '1.0']);
const ESCAPE = /\/\/\s*drift-ok:\s*\S.{2,}$/;

// A `// drift-ok: <reason>` that is a real comment on the line (not text inside a string). It excuses numbers only.
const escaped = (line) => {
  const m = ESCAPE.exec(line);
  if (!m) return false;
  return codeOnly(line, { keepStrings: true })[m.index] === ' ';
};

export function literalFindings(src, rel) {
  const code = codeOnly(src);
  const lines = src.split('\n');
  const findings = [];
  const lineOf = (i) => code.slice(0, i).split('\n').length;
  for (const [re, why] of LITERAL_RULES) {
    for (const m of code.matchAll(re)) {
      if (!why && ALLOWED_NUMBERS.has(m[0])) continue;
      const line = lineOf(m.index);
      if (!why && escaped(lines[line - 1])) continue;
      findings.push(`${rel}:${line}: ${why ?? `raw number ${m[0]} (use a spacing, radius, size or motion token; a number that is not a design value ends its line with // drift-ok: <reason>)`}`);
    }
  }
  return findings.sort((a, b) => parseInt(a.split(':')[1]) - parseInt(b.split(':')[1]));
}

export async function checkLiterals(root) {
  const { packageName: pkg } = JSON.parse(await readFile(join(root, 'brand.config.json'), 'utf8'));
  const findings = [];
  for (const f of await dartFiles(join(root, 'packages', pkg, 'lib/src/widgets'))) {
    findings.push(...literalFindings(await readFile(f, 'utf8'), relative(root, f)));
  }
  return findings;
}

// ---- imports

export async function checkBarrelImports(root) {
  const { packageName: pkg } = JSON.parse(await readFile(join(root, 'brand.config.json'), 'utf8'));
  const lib = join(root, 'packages', pkg, 'lib');
  const barrel = join(lib, `${pkg}.dart`);
  const findings = [];
  for (const f of await dartFiles(lib)) {
    const src = await readFile(f, 'utf8');
    for (const m of src.matchAll(/^\s*import\s+['"]([^'"]+)['"]/gm)) {
      const uri = m[1];
      const target = uri.startsWith(`package:${pkg}/`) ? join(lib, uri.slice(`package:${pkg}/`.length)) : /^[a-z]+:/.test(uri) ? null : resolve(dirname(f), uri);
      if (target !== barrel) continue;
      findings.push(`${relative(root, f)}:${src.slice(0, m.index).split('\n').length}: imports the package barrel from inside lib/ (import the file under src/ that defines the name)`);
    }
  }
  return findings;
}

export async function checkDrift(root, only = ['tokens', 'literals', 'imports']) {
  const out = {};
  if (only.includes('tokens')) out.tokens = await checkTokenDrift(root);
  if (only.includes('literals')) out.literals = await checkLiterals(root);
  if (only.includes('imports')) out.imports = await checkBarrelImports(root);
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const root = resolve(a.includes('--root') ? a[a.indexOf('--root') + 1] : join(dirname(fileURLToPath(import.meta.url)), '../..'));
  const only = a.includes('--only') ? a[a.indexOf('--only') + 1].split(',') : undefined;
  const res = await checkDrift(root, only);
  let failed = false;
  for (const [k, findings] of Object.entries(res)) {
    if (!findings.length) { console.log(`ok   drift ${k}`); continue; }
    failed = true;
    console.log(`FAIL drift ${k}: ${findings.length} finding(s)`);
    findings.forEach((f) => console.log('  ' + f));
  }
  process.exit(failed ? 1 : 0);
}

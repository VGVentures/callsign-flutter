// Spec ↔ widget checks for a generated repo (D39). For every spec in components/components.json:
//   - the widget class <Brand><Name> exists under packages/<pkg>/lib/src/widgets/ and is exported by the barrel;
//   - its unnamed constructor has exactly the spec's `api` parameters, in order, then super.key, with the same
//     required flags, field types and defaults;
//   - with --require-all: it has a behavior test, a golden test, a committed CI golden per theme and a Widgetbook
//     use-case.
// Specs without a widget are reported only with --require-all (Phase 5 and the verifier); before builders run they are
// listed as "not built". Exit 1 on any finding.
// Usage: node scripts/checks/api.mjs [--root <repo>] [--require-all]
import { readFile, readdir, access } from 'node:fs/promises';
import { join, resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pascal, enumDefault } from '../lib/schema.mjs';
import { codeOnly } from './drift.mjs';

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

// [start, end) of the body of `class <name> …{ … }`, found in `blank` (comments and strings blanked), or null.
function classSpan(blank, name) {
  const m = new RegExp(`\\bclass\\s+${name}\\b[^{]*\\{`).exec(blank);
  if (!m) return null;
  let depth = 1, i = m.index + m[0].length;
  const start = i;
  for (; i < blank.length && depth; i++) { if (blank[i] === '{') depth++; else if (blank[i] === '}') depth--; }
  return [start, i - 1];
}

// Whitespace-insensitive, and a double-quoted string without quotes inside reads as the same single-quoted one.
const norm = (s) => s.replace(/"([^"'\\$]*)"/g, "'$1'").replace(/\s+/g, ' ').replace(/\s*([<>,?()])\s*/g, '$1').replace(/,\)/g, ')').trim();

// Parses the unnamed constructor (`const new({…})`, `new({…})` or `<Class>({…})`) and the class-level final fields.
// `code` has comments blanked and strings kept; structure is read from a copy with strings blanked too (same offsets),
// so braces and commas inside string defaults never count.
export function parseWidget(code, cls) {
  const blank = codeOnly(code);
  const span = classSpan(blank, cls);
  if (!span) return null;
  const [bs, be] = span;
  const bodyBlank = blank.slice(bs, be), body = code.slice(bs, be);
  // Class-level text only: everything inside nested braces (method bodies, initializers) blanked.
  let top = '', depth = 0;
  for (const ch of bodyBlank) { if (ch === '}') depth--; top += depth > 0 && ch !== '\n' ? ' ' : ch; if (ch === '{') depth++; }
  const ctor = new RegExp(`(?:^|[;}\\s])(?:const\\s+)?(?:new|${cls})\\s*\\(\\s*\\{`).exec(top);
  if (!ctor) return { cls, params: null };
  let d = 1, i = ctor.index + ctor[0].length;
  const start = i;
  for (; i < bodyBlank.length && d; i++) { if (bodyBlank[i] === '{') d++; else if (bodyBlank[i] === '}') d--; }
  // Split on top-level commas, positions from the blanked copy, text from the real one.
  const parts = [];
  let from = start, nest = 0;
  for (let k = start; k < i - 1; k++) {
    const ch = bodyBlank[k];
    if ('(<[{'.includes(ch)) nest++;
    else if (')>]}'.includes(ch)) nest--;
    else if (ch === ',' && nest === 0) { parts.push(body.slice(from, k)); from = k + 1; }
  }
  parts.push(body.slice(from, i - 1));
  const fields = {};
  for (const f of top.matchAll(/(?:^|[;}\s])(?:late\s+)?final\s+([^;=]+?)\s+(\w+)\s*;/g)) fields[f[2]] = norm(body.slice(f.index + f[0].indexOf(f[1]), f.index + f[0].indexOf(f[1]) + f[1].length));
  const params = parts.map((p) => p.trim()).filter(Boolean).map((p) => {
    const m = /^(required\s+)?(this|super)\.(\w+)\s*(?:=\s*([\s\S]+))?$/.exec(p);
    if (m) return { name: m[3], required: Boolean(m[1]), super: m[2] === 'super', default: m[4] ? norm(m[4]) : undefined, type: fields[m[3]] };
    // A plain typed parameter (`String? label = 'x'`), not a field.
    const t = /^(required\s+)?([\s\S]+?)\s+(\w+)\s*(?:=\s*([\s\S]+))?$/.exec(p);
    if (t) return { name: t[3], required: Boolean(t[1]), super: false, default: t[4] ? norm(t[4]) : undefined, type: norm(t[2]) };
    return { raw: p };
  });
  return { cls, params };
}

export function compareApi(spec, parsed, at) {
  const out = [];
  if (!parsed.params) return [`${at}: no unnamed constructor with named parameters found`];
  const params = parsed.params.filter((p) => !(p.super && p.name === 'key'));
  if (!parsed.params.some((p) => p.super && p.name === 'key')) out.push(`${at}: constructor takes no super.key`);
  else if (!(parsed.params.at(-1).super && parsed.params.at(-1).name === 'key')) out.push(`${at}: super.key must come last`);
  const want = spec.api ?? [];
  const names = params.map((p) => p.name ?? p.raw);
  const wantNames = want.map((p) => p.name);
  for (const n of wantNames) if (!names.includes(n)) out.push(`${at}: missing parameter ${n}`);
  for (const n of names) if (!wantNames.includes(n)) out.push(`${at}: parameter ${n} is not in the spec's api`);
  const common = wantNames.filter((n) => names.includes(n));
  const order = names.filter((n) => wantNames.includes(n));
  if (common.join() !== order.join()) out.push(`${at}: parameter order is ${order.join(', ')}; the spec's is ${common.join(', ')}`);
  for (const w of want) {
    const p = params.find((x) => x.name === w.name);
    if (!p) continue;
    if (Boolean(w.required) !== p.required) out.push(`${at}.${w.name}: ${w.required ? 'must be' : 'must not be'} required`);
    if (p.type && norm(w.type) !== p.type) out.push(`${at}.${w.name}: type is ${p.type}; the spec's is ${w.type}`);
    if (!p.type) out.push(`${at}.${w.name}: no final field declares its type`);
    const wantDefault = w.default === undefined ? undefined : norm(enumDefault(w.type.replace(/\?$/, ''), w.default));
    const haveDefault = p.default === undefined ? undefined : enumDefault(w.type.replace(/\?$/, ''), p.default);
    if (wantDefault !== haveDefault) out.push(`${at}.${w.name}: default is ${haveDefault ?? 'none'}; the spec's is ${wantDefault ?? 'none'}`);
  }
  return out;
}

export async function checkApi(root, { requireAll = false } = {}) {
  const config = JSON.parse(await readFile(join(root, 'brand.config.json'), 'utf8'));
  const specPath = join(root, 'components/components.json');
  if (!(await exists(specPath))) return { findings: [], notBuilt: [], checked: [] };
  const spec = JSON.parse(await readFile(specPath, 'utf8'));
  const pkg = config.packageName;
  const files = await dartFiles(join(root, 'packages', pkg, 'lib/src/widgets'));
  const sources = await Promise.all(files.map(async (f) => [f, codeOnly(await readFile(f, 'utf8'), { keepStrings: true })]));
  const barrelPath = join(root, 'packages', pkg, 'lib/src/widgets/widgets.dart');
  const barrel = (await exists(barrelPath)) ? codeOnly(await readFile(barrelPath, 'utf8'), { keepStrings: true }) : '';
  const findings = [], notBuilt = [], checked = [];
  // Phase 4's done criteria per built spec (references/testing.md, widgetbook.md): a behavior test, a golden test with
  // a committed CI golden per theme, and a Widgetbook use-case that builds the class.
  const snake = `${config.brands[0].id.replace(/-/g, '_')}_`;
  const tests = join(root, 'packages', pkg, 'test/src/widgets');
  const useCases = (await dartFiles(join(root, 'apps/widgetbook/lib/use_cases'))).map((f) => f);
  const useCaseSrc = (await Promise.all(useCases.map((f) => readFile(f, 'utf8')))).join('\n');
  const themes = ['light', ...((await readFile(join(root, 'tokens/tokens.json'), 'utf8').then((t) => JSON.parse(t).theme?.dark, () => null)) ? ['dark'] : [])];
  const coverage = async (id, cls) => {
    const out = [];
    const base = `${snake}${id.replace(/-/g, '_')}`;
    if (!(await exists(join(tests, `${base}_test.dart`)))) out.push(`${id}: no behavior test test/src/widgets/${base}_test.dart`);
    if (!(await exists(join(tests, `${base}_golden_test.dart`)))) out.push(`${id}: no golden test test/src/widgets/${base}_golden_test.dart`);
    for (const th of themes) if (!(await exists(join(tests, 'goldens/ci', `${base}_states_${th}.png`)))) out.push(`${id}: no committed CI golden goldens/ci/${base}_states_${th}.png`);
    if (!new RegExp(`\\b${cls}\\b`).test(useCaseSrc)) out.push(`${id}: no Widgetbook use-case builds ${cls} (apps/widgetbook/lib/use_cases)`);
    return out;
  };
  for (const [id, c] of Object.entries(spec.components ?? {})) {
    const cls = `${pascal(spec.brand)}${c.name}`;
    const hit = sources.find(([, code]) => new RegExp(`\\bclass\\s+${cls}\\b`).test(code));
    if (!hit) { notBuilt.push(`${id}: ${cls} not found under packages/${pkg}/lib/src/widgets`); continue; }
    const rel = relative(root, hit[0]);
    const fromSrc = relative(join(root, 'packages', pkg, 'lib/src/widgets'), hit[0]);
    if (!new RegExp(`export\\s+['"]${fromSrc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`).test(barrel)) findings.push(`${rel}: not exported from lib/src/widgets/widgets.dart`);
    findings.push(...compareApi(c, parseWidget(hit[1], cls), `${rel} ${cls}`));
    if (requireAll) findings.push(...(await coverage(id, cls)));
    checked.push(id);
  }
  if (requireAll) findings.push(...notBuilt);
  return { findings, notBuilt, checked };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const root = resolve(a.includes('--root') ? a[a.indexOf('--root') + 1] : join(dirname(fileURLToPath(import.meta.url)), '../..'));
  const { findings, notBuilt, checked } = await checkApi(root, { requireAll: a.includes('--require-all') });
  if (!a.includes('--require-all')) for (const n of notBuilt) console.log(`note ${n} (not built yet)`);
  if (findings.length) {
    console.log(`FAIL api: ${findings.length} finding(s)`);
    findings.forEach((f) => console.log('  ' + f));
    process.exit(1);
  }
  console.log(`ok   api: ${checked.length} widget constructor(s) match their specs`);
}

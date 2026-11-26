// Generated documentation for a callsign-flutter repo: the gaps backlog, DESIGN.md's generated regions and the
// generated Claude skill. Authored prose lives outside `<!-- generated:<name> -->` regions and is never touched.
//
//   node scripts/docs/build.mjs [--root <repo>] [--check]
//
// Writes (in order):
//   1. docs/gaps.json        seeds every gap it can derive (keyed by `key`), keeps every field an author changed, closes
//                            seeded gaps whose cause is gone, appends new ones with the next G-id. Authored gaps stay.
//   2. DESIGN.md             created from templates/DESIGN.md.tmpl when missing; regions refreshed from tokens, specs,
//                            the contrast report and the gaps.
//   3. .claude/skills/<brand>-flutter-ui/SKILL.md (created when missing; regions refreshed) and its fully generated
//      references/components.md and references/tokens.md.
// --check writes nothing. It fails when a file is missing or stale, a DESIGN.md "## n." heading is missing or out of
// order, a section has no prose, prose holds a value (hex, 0x color, px) or a placeholder (TODO, TBD, lorem ipsum).
import { readFile, writeFile, mkdir, access, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leaves, makeResolver, themeIds, REF } from '../lib/tokens.mjs';
import { contrastReport } from '../tokens/build.mjs';
import { validate, enumDefault } from '../lib/schema.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const exists = (p) => access(p).then(() => true, () => false);
const json = async (p) => JSON.parse(await readFile(p, 'utf8'));
const optJson = async (p) => ((await exists(p)) ? json(p) : null);

export const camel = (s) => s.replace(/[-_.]+([a-z0-9])/g, (_, c) => c.toUpperCase());
const pascal = (s) => s.split(/[-_]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
const snake = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const cell = (v) => String(v).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const table = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n');

// The v1 core set (D03); anything else in a gap is out of scope for v1.
const CORE = new Set(['button', 'text-field', 'checkbox', 'radio', 'switch', 'chip', 'badge', 'avatar', 'icon', 'divider', 'text-styles', 'card', 'list-tile', 'app-bar', 'bottom-nav', 'dialog', 'sheet', 'toast', 'search-field']);
const GROUP_FIELD = { color: 'colors', type: 'typography', spacing: 'spacing', radius: 'radii', 'border-width': 'borderWidths', elevation: 'elevation', state: 'stateLayers', motion: 'motion' };
const OWNER = { component: 'design system team', foundation: 'design system team', asset: 'brand team', accessibility: 'design lead', evidence: 'design system team', decision: 'design lead', content: 'design lead' };

/** `semantic.<group>.<key…>` → the Dart expression on a BrandThemeData (D09 naming). */
export function dartField(path) {
  const [, group, ...rest] = path.split('.');
  return `${GROUP_FIELD[group]}.${camel(rest.join('-'))}`;
}

// ---------------------------------------------------------------- inputs

export async function loadRepo(root) {
  const config = await json(join(root, 'brand.config.json'));
  const tokens = await json(join(root, 'tokens/tokens.json'));
  const components = await optJson(join(root, 'components/components.json'));
  const evidence = await optJson(join(root, 'research/evidence.json'));
  const contrast = (await optJson(join(root, 'tokens/contrast.json')))?.themes ?? contrastReport(tokens);
  const brand = config.brands[0];
  const vars = { brand: snake(brand.id), Brand: pascal(brand.id), brandName: brand.name, package: config.packageName };
  const logoDir = join(root, 'assets/logos');
  const logos = (await exists(logoDir)) ? (await readdir(logoDir)).filter((f) => !f.startsWith('.')) : [];
  const built = {};
  for (const [id, spec] of Object.entries(components?.components ?? {})) {
    built[id] = await exists(join(root, 'packages', vars.package, 'lib/src/widgets', `${spec.tier}s`, `${vars.brand}_${snake(id)}.dart`));
  }
  return { root, config, tokens, components, evidence, contrast, vars, logos, built };
}

// ---------------------------------------------------------------- gaps

/** Every gap the repo's files imply, as {key, title, type, priority, detail, evidence?}. */
export function seedGaps({ config, tokens, components, evidence, contrast, logos }) {
  const out = [];
  const add = (g) => out.push({ owner: OWNER[g.type], ...g });
  for (const g of components?.gaps ?? []) {
    const core = CORE.has(g.type);
    add({
      key: `component:${g.type}`,
      title: g.rejected ? `${g.type} spec rejected in review` : core ? `No ${g.type} component` : `${g.type} is outside the v1 component set`,
      type: 'component',
      priority: core ? 'medium' : 'low',
      detail: g.why + (g.evidence?.length ? ` Evidence exists (${g.evidence.length} variant${g.evidence.length > 1 ? 's' : ''}); a spec can be written from it.` : ' No evidence: collect it (a form or settings page, the app, Figma) before specifying.'),
      ...(g.evidence?.length ? { evidence: g.evidence } : {}),
    });
  }
  for (const [id, spec] of Object.entries(components?.components ?? {})) {
    if (spec.status === 'proposed') add({ key: `decision:spec:${id}`, title: `Review the ${id} spec`, type: 'decision', priority: 'medium', detail: `The ${id} spec was never reviewed (status proposed, e.g. a --yes run). Run the component review and accept, edit or reject it.` });
    for (const [v, variant] of Object.entries(spec.variants ?? {})) {
      if (variant.derived) add({ key: `decision:derived:${id}.${v}`, title: `Confirm the derived ${id} ${v} variant`, type: 'decision', priority: 'low', detail: `${id}.${v} has no evidence; it was derived (${variant.description ?? 'no description'}). Confirm it is wanted, or remove it from the spec.` });
    }
  }
  const platforms = new Set(config.platforms);
  const touch = platforms.has('ios') || platforms.has('android');
  // Known limits of the Material-free foundation (process log P-09).
  if (platforms.has('ios')) add({ key: 'foundation:ios-back-swipe', title: 'No iOS edge-swipe back gesture', type: 'foundation', priority: 'medium', detail: 'BrandPageRoute slides pages but has no interactive edge-swipe back (Cupertino provides it). iOS users expect it; add a drag-to-pop gesture to the route.' });
  add({ key: 'foundation:context-menu-l10n', title: 'Text context menu labels are English only', type: 'foundation', priority: 'medium', detail: 'Cut, Copy, Paste and Select all are English strings in the foundation (Material keeps them in MaterialLocalizations). Add a localizations delegate before shipping other locales.' });
  if (touch) add({ key: 'foundation:collapsed-cursor-handle', title: 'No handle for a collapsed text cursor', type: 'foundation', priority: 'low', detail: 'brandTextSelectionControls draws selection handles but no handle under a collapsed cursor on touch devices, so the cursor cannot be dragged.' });
  add({ key: 'foundation:icon-text-scale', title: 'Icon sizes do not follow text scale', type: 'foundation', priority: 'low', detail: 'iconSizeFor uses the unscaled font size, so icons next to text stay the same size at large text scales.' });
  for (const f of config.fonts ?? []) {
    if (!f.files?.length) add({ key: `asset:font:${f.family}`, title: `No font files for ${f.family}`, type: 'asset', priority: 'high', detail: `brand.config.json names ${f.family}${f.licence ? ` (${f.licence})` : ''} but no files were supplied, so the package falls back to the platform font. Add the licensed files to fonts[].files and rerun the scaffold with --update.` });
  }
  if (logos.length) add({ key: 'asset:logo-widget', title: 'Logos are not bundled in the package', type: 'asset', priority: 'low', detail: `assets/logos holds ${logos.length} logo file(s) for docs and reviews; the package has no logo widget (D30). Bundle them as package assets with a logo widget when apps need one.` });
  for (const [theme, rows] of Object.entries(contrast ?? {})) {
    for (const r of rows) {
      if (r.pass || r.kind === 'forbidden') continue;
      add({ key: `contrast:${theme}:${r.fg}/${r.bg}`, title: `${r.fg} on ${r.bg} fails contrast (${theme})`, type: 'accessibility', priority: r.kind === 'required' ? 'high' : 'medium', detail: `${r.ratio}:1 in the ${theme} theme, under the ${r.min}:1 ${r.kind === 'required' ? 'text' : 'non-text (WCAG 1.4.11)'} minimum. Change one of the two roles in tokens.json, or record why it is acceptable.` });
    }
  }
  if (tokens.$extensions?.forge?.darkModeSource === 'derived') add({ key: 'decision:dark-derived', title: 'The dark theme is derived, not observed', type: 'decision', priority: 'medium', detail: 'theme.dark was derived from the light tokens (darkMode: derived). Every derived value is Confirm? yes until the brand approves it or dark-mode evidence replaces it.' });
  for (const s of evidence?.sources ?? []) {
    if (s.status === 'failed' || s.status === 'partial') add({ key: `evidence:${s.id}`, title: `Source ${s.status}: ${s.id}`, type: 'evidence', priority: s.status === 'failed' ? 'medium' : 'low', detail: `${s.ref ?? s.id} was ${s.status}${s.reason ? `: ${s.reason}` : ''}. Tokens and specs from it may be thin; collect it again or supply files.` });
  }
  return out;
}

/** Merge seeds into an existing backlog: authored fields win, ids are stable, vanished seeds close. */
export function mergeGaps(existing, seeds) {
  const gaps = (existing?.gaps ?? []).map((g) => ({ ...g }));
  const byKey = new Map(gaps.filter((g) => g.key).map((g) => [g.key, g]));
  let next = Math.max(0, ...gaps.map((g) => Number(g.id.slice(2)) || 0)) + 1;
  const seen = new Set();
  for (const s of seeds) {
    if (seen.has(s.key)) continue;
    seen.add(s.key);
    const g = byKey.get(s.key);
    if (g) { if (g.status === 'closed') g.status = 'open'; continue; }
    gaps.push({ id: `G-${String(next++).padStart(2, '0')}`, ...s, status: 'open' });
  }
  for (const g of gaps) if (g.key && !seen.has(g.key) && g.status !== 'closed') g.status = 'closed';
  return { version: 1, gaps };
}

// ---------------------------------------------------------------- regions

const REGION = /<!-- generated:([a-z-]+) -->\n?([\s\S]*?)<!-- \/generated:\1 -->/g;

export function fillRegions(text, regions, file) {
  const found = new Set();
  const out = text.replace(REGION, (_, name) => {
    found.add(name);
    if (!(name in regions)) throw new Error(`${file}: unknown generated region "${name}"`);
    return `<!-- generated:${name} -->\n${regions[name].trim()}\n<!-- /generated:${name} -->`;
  });
  const missing = Object.keys(regions).filter((r) => !found.has(r));
  if (missing.length) throw new Error(`${file}: generated region(s) missing: ${missing.join(', ')}`);
  return out;
}

const stripRegions = (text) => text.replace(REGION, '').replace(/<!--[\s\S]*?-->/g, '');

/** Prose problems in an authored file: sections without prose, values or placeholders outside regions. */
export function proseProblems(text, file, { headings = null } = {}) {
  const problems = [];
  const body = stripRegions(text.replace(/^---\n[\s\S]*?\n---\n/, ''));
  if (/\b(TODO|TBD)\b|lorem ipsum/i.test(body)) problems.push(`${file}: placeholder text (TODO, TBD or lorem ipsum) outside generated regions`);
  const value = body.match(/#(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{3,4})\b|0x[0-9A-Fa-f]{8}\b|\b(?:rgba?|hsla?)\(|\b\d+(\.\d+)?\s*(px|logical pixels?|dp|pt)\b/i);
  if (value) problems.push(`${file}: "${value[0]}" outside a generated region; name the token instead`);
  const sections = body.split(/^## /m).slice(1);
  for (const s of sections) {
    const [title, ...rest] = s.split('\n');
    if (!rest.join('\n').replace(/^#+ .*$/gm, '').trim()) problems.push(`${file}: section "${title.trim()}" has no prose`);
  }
  if (headings) {
    const nums = [...text.matchAll(/^## (\d+)\. /gm)].map((m) => Number(m[1]));
    const want = headings.map((_, i) => i + 1);
    if (JSON.stringify(nums) !== JSON.stringify(want)) problems.push(`${file}: "## n." headings must be ${want.join(', ')} in order (found ${nums.join(', ') || 'none'})`);
  }
  return problems;
}

// ---------------------------------------------------------------- DESIGN.md regions

const fmt = (v) => {
  if (typeof v === 'number') return String(v);
  if (Array.isArray(v) && v.every((x) => typeof x === 'number')) return `cubic(${v.join(', ')})`;
  if (Array.isArray(v)) return v.map((s) => `${s.x ?? 0} ${s.y ?? 0} ${s.blur ?? 0}${s.spread ? ` ${s.spread}` : ''} ${s.color}`).join(', ');
  return String(v);
};

function tokenRows(T, group, columns) {
  const r = makeResolver(T);
  const themes = themeIds(T);
  return leaves(T.semantic[group] ?? {}).map(([p, leaf]) => {
    const path = `semantic.${group}.${p.join('.')}`;
    // Resolve the semantic path in each theme (theme.dark overrides semantic leaves, not core ones).
    return [`\`${p.join('.')}\``, ...columns((theme) => r(`{${path}}`, theme), themes), `\`${dartField(path)}\``];
  });
}

export function designRegions(repo, gaps) {
  const { config, tokens: T, components, contrast, vars, built } = repo;
  const themes = themeIds(T);
  const brand = config.brands[0];
  const derivedDark = T.$extensions?.forge?.darkModeSource === 'derived';
  const regions = {};
  regions.overview = table(['Fact', 'Value'], [
    ['Package', `\`${vars.package}\``],
    ['Brand', brand.name],
    ['Platforms', config.platforms.join(', ')],
    ['Themes', themes.join(', ') + (derivedDark ? ' (dark derived from light, to confirm)' : '')],
    ['Fonts', (config.fonts ?? []).map((f) => `${f.family}${f.files?.length ? '' : ' (no files yet)'}`).join(', ') || 'platform default'],
    ['Components', `${Object.keys(components?.components ?? {}).length} specified, ${Object.values(built).filter(Boolean).length} built, ${(components?.gaps ?? []).length} gaps`],
    ['Sources', 'tokens/tokens.json, components/components.json, tokens/contrast.json, docs/gaps.json'],
  ]);
  regions.color = table(['Role', ...themes.map((t) => t[0].toUpperCase() + t.slice(1)), 'Dart'], tokenRows(T, 'color', (get, ts) => ts.map((t) => get(t))));
  regions.typography = table(['Role', 'Family', 'Size', 'Weight', 'Line height', 'Letter spacing', 'Dart'], tokenRows(T, 'type', (get) => {
    const v = get('light');
    return [v.fontFamily, v.fontSize, v.fontWeight, v.lineHeight ?? '', v.letterSpacing ?? 0];
  }));
  const simple = (group) => tokenRows(T, group, (get) => [fmt(get('light'))]);
  regions.spacing = table(['Token', 'Logical pixels', 'Dart'], simple('spacing'));
  regions.shape = ['**Radii**', '', table(['Token', 'Radius', 'Dart'], simple('radius')), '', '**Border widths**', '', table(['Token', 'Width', 'Dart'], simple('border-width')), '', '**Elevation**', '', table(['Token', 'Shadows (x y blur [spread] color)', 'Dart'], simple('elevation'))].join('\n');
  regions.states = ['**State layers** (overlay opacity over the content color; disabled dims colors to this alpha)', '', table(['Token', 'Opacity', 'Dart'], simple('state')), '', '**Motion** (milliseconds, or a cubic curve)', '', table(['Token', 'Value', 'Dart'], simple('motion'))].join('\n');
  const specs = Object.entries(components?.components ?? {});
  regions.components = specs.length
    ? table(['Component', 'Class', 'Tier', 'Variants', 'Sizes', 'States', 'Status'], specs.map(([id, s]) => [
      id, `\`${vars.Brand}${s.name}\``, s.tier,
      Object.entries(s.variants).map(([k, v]) => k + (v.derived ? ' (derived)' : '')).join(', '),
      Object.keys(s.sizes ?? {}).join(', ') || '—', s.states.join(', ') || '—',
      `${s.status}${built[id] ? ', built' : ', not built'}`,
    ]))
    : 'No component specs yet (`components/components.json`).';
  const failing = Object.entries(contrast).flatMap(([t, rows]) => rows.filter((r) => !r.pass).map((r) => [t, r.fg, r.bg, `${r.ratio}:1`, `${r.min}:1`, r.kind]));
  const counts = Object.entries(contrast).map(([t, rows]) => `${t}: ${rows.filter((r) => r.pass && r.kind !== 'forbidden').length} of ${rows.filter((r) => r.kind !== 'forbidden').length} pairs pass`).join('; ');
  regions.contrast = [`Contrast report (\`tokens/contrast.json\`): ${counts}.`, '', failing.length ? table(['Theme', 'Foreground', 'Background', 'Ratio', 'Minimum', 'Kind'], failing) : 'Every required and advisory pair passes.'].join('\n');
  regions.usage = ['```dart', `import 'package:${vars.package}/${vars.package}.dart';`, '', 'void main() => runApp(', '  BrandApp(', '    title: \'' + brand.name.replace(/'/g, "\\'") + '\',', '    home: const HomeScreen(),', '  ),', ');', '```', '', 'Read tokens with `BrandTheme.of(context)` (for example `BrandTheme.of(context).colors.primary`); never write colors, sizes or durations in app code.'].join('\n');
  const open = gaps.gaps.filter((g) => g.status !== 'closed');
  const rank = { high: 0, medium: 1, low: 2 };
  regions.gaps = open.length
    ? [`${open.length} open (${['high', 'medium', 'low'].map((p) => `${open.filter((g) => g.priority === p).length} ${p}`).join(', ')}). Source: \`docs/gaps.json\`.`, '', table(['ID', 'Priority', 'Type', 'Gap', 'Owner'], [...open].sort((a, b) => rank[a.priority] - rank[b.priority] || a.id.localeCompare(b.id)).map((g) => [g.id, g.priority, g.type, g.title, g.owner]))].join('\n')
    : 'No open gaps.';
  return regions;
}

// ---------------------------------------------------------------- the generated skill

export function skillFiles(repo) {
  const { tokens: T, components, vars, built } = repo;
  const specs = Object.entries(components?.components ?? {});
  const ready = specs.filter(([id]) => built[id]);
  const rules = [
    `- Import \`package:${vars.package}/${vars.package}.dart\` and \`package:flutter/widgets.dart\`. Never import \`material.dart\` or \`cupertino.dart\`: the package is Material-free and its widgets do not read Material themes.`,
    '- Wrap the app in `BrandApp` (not `MaterialApp`); it supplies the theme, text style, scroll behavior and routes.',
    '- Read every design value from `BrandTheme.of(context)`: `colors`, `typography`, `spacing`, `radii`, `borderWidths`, `elevation`, `stateLayers`, `motion`. No hex, `Color(…)`, raw paddings, radii or durations in app code.',
    `- Use the ${vars.brandName} widgets below before composing your own; a custom control uses the foundation (\`BrandInteractive\`, \`StateLayer\`, \`FocusRing\`, \`BrandTapTarget\`) so it behaves like the rest.`,
    '- Dialogs, sheets and toasts go through `showBrandDialog`, `showBrandSheet` and `BrandToastHost` (put `BrandToastHost` in `BrandApp.builder`).',
    '- Give every icon-only control a semantic label, and keep text on the color pairs the contrast report passes.',
    ...(T.$extensions?.rules?.neverTextOn ?? []).map((r) => `- Never set ${r.text.replace(REF, '$1')} text on ${r.background.replace(REF, '$1')}: ${r.why}`),
  ].join('\n');
  const catalog = ready.length
    ? table(['Need', 'Widget', 'Variants'], ready.map(([id, s]) => [s.description, `\`${vars.Brand}${s.name}\``, Object.keys(s.variants).join(', ')]))
    : 'No widgets are built yet; compose from the foundation and tokens.';
  const comp = [`<!-- GENERATED by \`npm run docs\` from components/components.json. Do not edit. -->`, '', `# ${vars.brandName} widgets`, ''];
  for (const [id, s] of specs) {
    const cls = `${vars.Brand}${s.name}`;
    comp.push(`## ${cls}${built[id] ? '' : ' (specified, not built yet)'}`, '', s.description, '');
    if (s.api?.length) {
      const sig = s.api.map((p) => `  ${p.required ? 'required ' : ''}${p.type} ${p.name}${p.default !== undefined ? ` = ${enumDefault(p.type.replace(/\?$/, ''), p.default)}` : ''},`);
      comp.push('```dart', `${cls}({`, ...sig, '  Key? key,', '})', '```', '');
      for (const p of s.api.filter((x) => x.description)) comp.push(`- \`${p.name}\`: ${p.description}`);
    }
    const variants = Object.keys(s.variants);
    if (variants.length > 1) comp.push(`- **Variants** (\`${cls}Variant\`): ${variants.map((v) => `\`${v}\`${s.variants[v].description ? ` (${s.variants[v].description.replace(/\.$/, '')})` : ''}`).join(', ')}. Default \`${s.defaults?.variant ?? variants[0]}\`.`);
    if (s.sizes) comp.push(`- **Sizes** (\`${cls}Size\`): ${Object.keys(s.sizes).map((k) => `\`${k}\``).join(', ')}. Default \`${s.defaults?.size ?? Object.keys(s.sizes)[0]}\`.`);
    comp.push(`- **States:** ${s.states.join(', ') || 'none'}.`);
    for (const b of s.behavior ?? []) comp.push(`- ${b}`);
    if (s.semantics) comp.push(`- **Semantics:** ${s.semantics.role}, labelled by ${s.semantics.label ?? 'its text'}.${(s.semantics.notes ?? []).map((n) => ` ${n}`).join('')}`);
    comp.push('');
  }
  if (components?.gaps?.length) comp.push('## Not available', '', ...components.gaps.map((g) => `- **${g.type}:** ${g.why}`), '');
  const tok = [`<!-- GENERATED by \`npm run docs\` from tokens/tokens.json. Do not edit. -->`, '', `# ${vars.brandName} tokens`, '', 'Read each one as `BrandTheme.of(context).<Dart>`. Values differ per theme; never copy them into code.', ''];
  for (const group of Object.keys(GROUP_FIELD)) {
    const rows = leaves(T.semantic[group] ?? {}).map(([p]) => [`\`semantic.${group}.${p.join('.')}\``, `\`${dartField(`semantic.${group}.${p.join('.')}`)}\``]);
    if (rows.length) tok.push(`## ${group}`, '', table(['Token', 'Dart'], rows), '');
  }
  return { regions: { rules, catalog }, components: comp.join('\n').trimEnd() + '\n', tokens: tok.join('\n').trimEnd() + '\n' };
}

// ---------------------------------------------------------------- main

const render = (s, vars) => s.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
const DESIGN_HEADINGS = ['Overview', 'Color', 'Typography', 'Spacing and layout', 'Shape, borders and elevation', 'Interaction states and motion', 'Components', 'Accessibility', 'Using the package', 'Gaps'];

export async function buildDocs(root, { check = false, log = console.log } = {}) {
  const repo = await loadRepo(root);
  const { vars } = repo;
  const problems = [];
  const writes = [];
  const want = async (rel, content) => {
    const p = join(root, rel);
    const have = (await exists(p)) ? await readFile(p, 'utf8') : null;
    if (have === content) return;
    if (check) problems.push(have === null ? `${rel}: missing (run npm run docs)` : `${rel}: out of date (run npm run docs)`);
    else writes.push([p, content]);
  };

  // 1. gaps
  const gapsPath = join(root, 'docs/gaps.json');
  const existing = await optJson(gapsPath);
  if (existing) {
    const errs = validate(await json(join(root, 'schema/gaps.schema.json')), existing);
    if (errs.length) throw new Error('docs/gaps.json:\n  ' + errs.join('\n  '));
  }
  const gaps = mergeGaps(existing, seedGaps(repo));
  await want('docs/gaps.json', JSON.stringify({ $schema: '../schema/gaps.schema.json', ...gaps }, null, 2) + '\n');

  // 2. DESIGN.md
  const designPath = join(root, 'DESIGN.md');
  const designSrc = (await exists(designPath)) ? await readFile(designPath, 'utf8') : render(await readFile(join(HERE, 'templates/DESIGN.md.tmpl'), 'utf8'), vars);
  const design = fillRegions(designSrc, designRegions(repo, gaps), 'DESIGN.md');
  await want('DESIGN.md', design);
  if (check) problems.push(...proseProblems(design, 'DESIGN.md', { headings: DESIGN_HEADINGS }));

  // 3. the generated skill
  const skillName = `${vars.brand.replace(/_/g, '-')}-flutter-ui`;
  const skillDir = `.claude/skills/${skillName}`;
  // Front matter: a hyphenated name that matches the folder, and a description as a double-quoted YAML scalar (a JSON
  // string is one), so a brand name with ": " or " #" can't break it.
  const skillVars = { ...vars, skillName, skillDescription: JSON.stringify(`Build Flutter screens with the ${vars.brandName} design system (${vars.package}), which is Material-free: which widget to use, how to read tokens through BrandTheme, and the rules every screen must follow. Use when writing or reviewing Flutter UI code in an app that depends on ${vars.package}.`) };
  const skill = skillFiles(repo);
  const skillPath = join(root, skillDir, 'SKILL.md');
  const skillSrc = (await exists(skillPath)) ? await readFile(skillPath, 'utf8') : render(await readFile(join(HERE, 'templates/SKILL.md.tmpl'), 'utf8'), skillVars);
  const skillMd = fillRegions(skillSrc, skill.regions, `${skillDir}/SKILL.md`);
  await want(`${skillDir}/SKILL.md`, skillMd);
  await want(`${skillDir}/references/components.md`, skill.components);
  await want(`${skillDir}/references/tokens.md`, skill.tokens);
  if (check) problems.push(...proseProblems(skillMd, `${skillDir}/SKILL.md`));

  for (const [p, content] of writes) {
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, content);
  }
  const open = gaps.gaps.filter((g) => g.status !== 'closed').length;
  if (check) {
    if (problems.length) log(`FAIL docs:\n  ${problems.join('\n  ')}`);
    else log(`ok   docs: DESIGN.md, ${skillDir} and docs/gaps.json are current (${open} open gaps)`);
  } else log(`ok   docs: ${writes.length} file(s) written, ${open} open gaps`);
  return { problems, gaps, written: writes.map(([p]) => p) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const root = resolve(a.includes('--root') ? a[a.indexOf('--root') + 1] : join(HERE, '../..'));
  try {
    const { problems } = await buildDocs(root, { check: a.includes('--check') });
    process.exit(problems.length ? 1 : 0);
  } catch (e) {
    console.error(`FAIL docs: ${e.message}`);
    process.exit(1);
  }
}

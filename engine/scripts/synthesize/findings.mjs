// Build the findings review (tokens) from tokens/tokens.json + research/evidence.json (+ brand.config.json fonts,
// assets/manifest.min.json logos). Ported from callsign-brand-forge for app-UI tokens (D07, D24).
//
// Discovery first: the review is whatever synthesis produced, not a fixed form.
// - A baseline of sections is offered when there is something for it: colors, contrast, typography, state layers,
//   shape and elevation, spacing, motion, logos.
// - Every other token group or rule group becomes its own section, marked discovered. Rules whose key matches a
//   section go there; the rest go to "Other rules".
// - Evidence kinds that no token cites are listed in "Seen in research, not in the system yet".
// - Synthesis can name or regroup sections as data: $extensions.forge.review.sections =
//   [{ id, title, blurb?, paths: [...] }]. Custom sections win over the baseline.
// - The dark theme's overrides (theme.dark.semantic.*) are reviewed next to their light role.
// - Contrast pairs that fail (tokens/contrast.json kinds required and advisory, D16) are review items of kind
//   "check": read-only, fixed by editing the colors they name.
// - Paths listed in $extensions.forge.derived (or under one) are marked derived, with low confidence.
//
// Items keep brand-forge's shape ({ id, order, section, group, path, label, kind, proposed, value, note, ... }) so
// the review page and apply-findings.mjs stay the same. `css` is a CSS rendering of the value for the page's sample
// (numbers are logical pixels, durations milliseconds).
// Usage: node scripts/synthesize/findings.mjs [--root <repo>]   -> .forge/findings.json
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname, resolve, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadTokens, makeResolver, leaves } from '../lib/tokens.mjs';
import { deltaE, isHex, normHex } from '../lib/color.mjs';
import { loadRedirects, resolveId } from '../lib/evidence.mjs';
import { contrastReport, fontWeightOf, isItalic } from '../tokens/build.mjs';

export const BASELINE = [
  { id: 'colors', title: 'Colors', preview: 'roles', blurb: 'Every color role, light and dark, and any palette color no role uses. Edit any hex, or note what feels off. The preview draws a few controls from these roles.', paths: ['core.color', 'semantic.color', 'theme.dark.semantic.color', '$extensions.rules.neverTextOn'] },
  { id: 'contrast', title: 'Contrast', blurb: 'Color pairs that miss their WCAG target. Text needs 4.5:1; focus rings, outlines and filled controls need 3:1 against the surface. Fix a pair by editing its colors in Colors, or note why the brand keeps it.', paths: ['contrast'] },
  { id: 'typography', title: 'Typography', blurb: 'Font families, weights, sizes and the type roles widgets use (display, headline, title, body, label).', paths: ['core.font', 'semantic.type', 'theme.dark.semantic.type', '$extensions.rules.fontWeights', '$extensions.rules.uppercase'] },
  { id: 'states', title: 'State layers', tab: 'States', blurb: 'How controls show hover, press, focus and disabled without Material ink: an overlay of the content color at these opacities. Also the text-selection highlight and the scrim behind dialogs.', paths: ['semantic.state', 'core.opacity', 'theme.dark.semantic.state'] },
  { id: 'shape', title: 'Shape and elevation', tab: 'Shape', blurb: 'Corner radii, border widths and shadows.', paths: ['core.radius', 'semantic.radius', 'core.border-width', 'semantic.border-width', 'core.elevation', 'semantic.elevation', 'theme.dark.semantic.elevation'] },
  { id: 'spacing', title: 'Spacing', blurb: 'The spacing scale and the insets and gaps widgets use.', paths: ['core.spacing', 'semantic.spacing'] },
  { id: 'motion', title: 'Motion', blurb: 'Durations and easing for state changes and overlays.', paths: ['core.motion', 'semantic.motion', '$extensions.rules.motion'] },
  { id: 'logos', title: 'Logos', blurb: 'The logo files picked for each ground, and the logo rules.', paths: ['logo', '$extensions.rules.logo'] },
];
const TAIL = [
  { id: 'rules', title: 'Other rules', tab: 'Rules', blurb: 'Brand rules that no other section covers.' },
  { id: 'observed', title: 'Seen in research, not in the system yet', tab: 'Not tracked yet', blurb: 'Patterns the research found that no token or rule captures yet. Note anything that should be tracked, and request changes to have it added.' },
];

const titleCase = (s) => String(s).replace(/[-_]+/g, ' ').replace(/([a-z])([A-Z])/g, (_, a, b) => `${a} ${b.toLowerCase()}`).replace(/^\w/, (c) => c.toUpperCase());
const RULE_LABEL = { minWidthPx: 'Minimum width', clearSpace: 'Clear space', caseSensitive: 'Keep exact case' };
const WORD = { sm: 'Small', md: 'Medium', lg: 'Large', xl: 'Extra large' };

/** A name a reviewer recognizes for a token path. The path itself is shown under it. */
export function humanLabel(path) {
  const parts = String(path).split('.');
  const dark = parts[0] === 'theme';
  const p = dark ? parts.slice(2) : parts; // theme.dark.semantic.x -> semantic.x
  const last = p.at(-1), name = WORD[last] ?? titleCase(last);
  const suffix = dark ? ' (dark)' : '';
  const j = p.join('.');
  if (/^core\.font\.family\./.test(j)) return `${name} font`;
  if (/^core\.font\.weight\./.test(j)) return `${name} weight`;
  if (/^core\.font\.size\./.test(j)) return `Text size ${last}`;
  if (/^core\.font\.line-height\./.test(j)) return `${name} line height`;
  if (/^core\.font\.letter-spacing\./.test(j)) return `${name} letter spacing`;
  if (/^semantic\.type\./.test(j)) return `${titleCase(p[2])} ${String(last).toUpperCase()}${suffix}`;
  if (/^core\.spacing\./.test(j)) return `Space ${last}`;
  if (/^core\.radius\./.test(j)) return `${name} radius`;
  if (/^core\.border-width\./.test(j)) return `${name} border`;
  if (/^core\.elevation\./.test(j)) return `Elevation ${last}`;
  if (/^core\.opacity\./.test(j)) return `Opacity ${last}`;
  if (/^core\.motion\.[^.]+\./.test(j)) return `${name} ${p[2]}`;
  if (/^semantic\.state\./.test(j)) return `${name} layer${suffix}`;
  if (/^core\.color\./.test(j)) return titleCase(p.slice(2).join(' '));
  return `${name}${suffix}`;
}

const px = (n) => `${n}px`;
const shadowCss = (list) => (Array.isArray(list) && list.length ? list.map((s) => `${s.x}px ${s.y}px ${s.blur}px ${s.spread ?? 0}px ${s.color}`).join(', ') : 'none');

/** The page's sample kind and a CSS rendering of a resolved value, from the path and the value's shape. */
export function sampleFor(path, v) {
  const j = String(path).replace(/^theme\.dark\./, '');
  if (isHex(String(v))) return { sample: null, css: null };
  if (/^semantic\.type\./.test(j) && v && typeof v === 'object') return { sample: 'type-role', css: `font-family:'${v.fontFamily}';font-size:${px(v.fontSize)};font-weight:${v.fontWeight};line-height:${v.lineHeight}${v.letterSpacing != null ? `;letter-spacing:${px(v.letterSpacing)}` : ''}` };
  if (/font\.family/.test(j)) return { sample: 'font-family', css: `'${v}'` };
  if (/font\.weight/.test(j)) return { sample: 'font-weight', css: String(v) };
  if (/font\.size/.test(j)) return { sample: 'font-size', css: px(v) };
  if (/elevation/.test(j)) return { sample: 'shadow', css: shadowCss(v) };
  if (/easing/.test(j) && Array.isArray(v)) return { sample: 'easing', css: `cubic-bezier(${v.join(', ')})` };
  if (/motion/.test(j) && typeof v === 'number') return { sample: 'duration', css: `${v}ms` };
  if (/radius/.test(j)) return { sample: 'radius', css: px(Math.min(v, 999)) };
  if (/border-width/.test(j)) return { sample: 'border', css: px(v) };
  if (/spacing/.test(j)) return { sample: 'space', css: px(v) };
  if (/opacity|\.state\./.test(j) && typeof v === 'number') return { sample: 'opacity', css: String(v) };
  return { sample: null, css: null };
}

const show = (v) => (Array.isArray(v) && !v.length ? 'none' : Array.isArray(v) ? v.map((x) => (typeof x === 'object' ? JSON.stringify(x) : x)).join(', ') : v && typeof v === 'object' ? JSON.stringify(v) : String(v));
const typeText = (v) => `${v.fontFamily} · ${v.fontSize} · ${v.fontWeight} · ${v.lineHeight}${v.letterSpacing != null ? ` · ${v.letterSpacing}` : ''}`;

/** The brand's font families for review-page samples: font files from brand.config.json, else Google Fonts, else none. */
export async function brandFonts(root, T) {
  const cfg = JSON.parse(await readFile(join(root, 'brand.config.json'), 'utf8').catch(() => '{}'));
  const used = new Set(leaves(T.core?.font?.family ?? {}).map(([, l]) => l.$value));
  const weights = [...new Set(leaves(T.core?.font?.weight ?? {}).map(([, l]) => l.$value))].sort((a, b) => a - b);
  const google = T.$extensions?.forge?.fonts?.googleFonts === true;
  return [...used].map((family) => {
    const conf = (cfg.fonts ?? []).find((f) => f.family === family);
    const files = (conf?.files ?? []).map((f) => ({ path: `packages/${cfg.packageName}/fonts/${basename(f)}`, weight: fontWeightOf(f), style: isItalic(f) ? 'italic' : 'normal', url: null }));
    return { family, source: files.length ? 'files' : google ? 'google' : 'none', weights, ...(files.length ? { files } : {}) };
  });
}

export async function buildFindings(root) {
  const T = await loadTokens(root);
  const res = makeResolver(T);
  const ev = JSON.parse(await readFile(join(root, 'research', 'evidence.json'), 'utf8').catch(() => '{"candidates":[]}'));
  const manifest = (await readFile(join(root, 'assets', 'manifest.min.json'), 'utf8').catch(() => '')).split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const cands = ev.candidates ?? [];
  const byId = Object.fromEntries(cands.map((c) => [c.id, c]));
  const cite = T.$extensions?.forge?.evidence ?? {};
  const derivedPaths = T.$extensions?.forge?.derived ?? [];
  const reviewedPaths = new Set(T.$extensions?.forge?.reviewed ?? []);
  const isDerived = (path) => !reviewedPaths.has(path) && derivedPaths.some((d) => path === d || path.startsWith(d + '.'));
  const describe = (c) => `${typeof c.value === 'object' ? c.value?.id ?? c.kind : c.value} · ${c.role ?? c.kind} · seen ${c.count ?? 1}× · ${(c.sources ?? []).map((s) => s.where).filter(Boolean).slice(0, 1).join('')}`.slice(0, 180);
  const redirects = await loadRedirects(root);
  const at = (id) => byId[resolveId(id, redirects)];
  const evidenceFor = (path) => (cite[path] ?? []).map(at).filter(Boolean);
  const confidenceFor = (path) => {
    if (isDerived(path)) return 0.3;
    const e = evidenceFor(path);
    return e.length ? Math.max(...e.map((c) => c.confidence ?? 0.5)) : 0.3;
  };
  const colorAlts = (hex) => cands
    .filter((c) => c.kind === 'color' && !c.noise && isHex(c.value) && normHex(c.value) !== normHex(hex) && deltaE(c.value, hex) < 25)
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, 3).map((c) => ({ value: normHex(c.value), note: `${c.role ?? ''} ×${c.count ?? 1}`.trim() }));

  // ---- sections: custom (from tokens) + baseline, matched by longest path prefix; anything else gets an auto section.
  const custom = (T.$extensions?.forge?.review?.sections ?? []).filter((s) => s?.id && s?.title);
  const defs = [...custom.map((s) => ({ ...s, custom: true })), ...BASELINE.filter((b) => !custom.some((c) => c.id === b.id))];
  const prefixOf = (p, path) => path === p || path.startsWith(p + '.');
  const auto = new Map();
  const sectionFor = (path, fallback) => {
    let best = null, len = -1;
    for (const d of defs) for (const p of d.paths ?? []) if (prefixOf(p, path) && p.length + (d.custom ? 1000 : 0) > len) { best = d.id; len = p.length + (d.custom ? 1000 : 0); }
    if (best) return best;
    if (fallback) return fallback;
    const parts = path.replace(/^theme\.dark\./, '').split('.');
    const g = parts[0] === '$extensions' ? parts[2] : parts[1];
    const id = String(g ?? 'other').toLowerCase();
    if (defs.some((d) => d.id === id)) return id;
    if (parts[0] === '$extensions' && !auto.has(id)) return 'rules';
    if (!auto.has(id)) auto.set(id, { id, title: titleCase(g), blurb: `Discovered in the research: every ${titleCase(g).toLowerCase()} token and rule.`, auto: true });
    return id;
  };

  const items = [];
  let order = 0;
  const push = (r) => items.push({
    order: order++, group: '', kind: 'text', sample: null, css: null, alternatives: [], evidence: [], confidence: 0.6, why: '', value: null, note: '', derived: false,
    ...r, section: r.section ?? sectionFor(r.path), id: r.id ?? r.path.replace(/\./g, '__'),
  });
  const tokenItem = (path, leaf, theme, extra = {}) => {
    let v;
    try { v = res(leaf.$value, theme); } catch { v = leaf.$value; }
    const hex = isHex(String(v));
    const typeRole = v && typeof v === 'object' && !Array.isArray(v) && 'fontSize' in v;
    const { sample, css } = sampleFor(path, v);
    const derived = isDerived(path);
    push({
      path, label: humanLabel(path), kind: hex ? 'color' : 'text',
      proposed: hex ? normHex(v) : typeRole ? typeText(v) : show(v),
      sample, css, alternatives: hex ? colorAlts(v) : [], evidence: evidenceFor(path).map(describe), confidence: confidenceFor(path),
      why: [leaf.$description, derived ? 'Derived, not collected: confirm it.' : ''].filter(Boolean).join(' '), derived,
      ...(typeRole ? { readonly: true } : {}), ...extra,
    });
  };
  const ruleItem = (key, label, proposed, extra = {}) => push({ id: `rule__${key.replace(/\./g, '_')}`, path: `$extensions.rules.${key}`, kind: 'rule', label, proposed: String(proposed), ...extra });
  const R = T.$extensions?.rules ?? {};
  const referenced = new Set((JSON.stringify(T).match(/\{core\.color\.[^}]+\}/g) ?? []).map((m) => m.slice(1, -1)));

  // Semantic roles (light), each followed by its dark override when there is one.
  const dark = T.theme?.dark?.semantic ?? {};
  for (const [parts, leaf] of leaves(T.semantic ?? {}, ['semantic'])) {
    const path = parts.join('.');
    const group = parts[1] === 'color' ? 'Roles' : `${titleCase(parts[1])} roles`;
    tokenItem(path, leaf, 'light', { group });
    const dl = parts.slice(1).reduce((o, k) => o?.[k], dark);
    if (dl && '$value' in dl) tokenItem(`theme.dark.${path}`, dl, 'dark', { group: parts[1] === 'color' ? 'Dark theme' : `${titleCase(parts[1])} roles (dark)` });
  }
  // Dark overrides of keys the light theme lacks (allowed: extras).
  for (const [parts, leaf] of leaves(dark, ['theme', 'dark', 'semantic'])) {
    const path = parts.join('.');
    if (!items.some((i) => i.path === path)) tokenItem(path, leaf, 'dark', { group: 'Dark theme' });
  }
  // Core: every group. Palette colors already shown through a role are skipped (edit the role instead).
  for (const [parts, leaf] of leaves(T.core ?? {}, ['core'])) {
    const path = parts.join('.');
    if (parts[1] === 'color' && referenced.has(path)) continue;
    const group = parts[1] === 'color' ? 'Other palette colors' : parts.length > 3 ? titleCase(parts.slice(1, -1).join(' ')) : titleCase(parts[1]);
    tokenItem(path, leaf, 'light', { group });
  }

  // Contrast: failing required and advisory pairs, per theme (D16). Read-only; the fix is a color edit.
  for (const [theme, rows] of Object.entries(contrastReport(T))) {
    for (const r of rows.filter((x) => !x.pass && x.kind !== 'forbidden')) {
      push({
        id: `contrast__${theme}__${r.fg}__${r.bg}`, path: `contrast.${theme}.${r.fg}.${r.bg}`, section: sectionFor('contrast'), kind: 'check', readonly: true,
        group: theme === 'light' ? 'Light theme' : 'Dark theme', label: `${titleCase(r.fg)} on ${titleCase(r.bg)}`,
        proposed: `${r.fgHex} on ${r.bgHex}: ${r.ratio}:1, needs ${r.min}:1 (${r.kind === 'required' ? 'text' : 'non-text UI'})`,
        sample: 'pair', confidence: r.kind === 'required' ? 0.2 : 0.4,
        why: r.kind === 'required' ? 'Text below 4.5:1 is unreadable for many people and fails the build (npm run tokens -- --strict).' : 'WCAG 1.4.11 asks 3:1 for the edges and fills people need to see a control. A brand may keep it as a trade-off: say so in a note.',
      });
    }
  }

  // Rules: known ones get readable labels; any other key is shown as data, in the section its key matches.
  for (const [key, v] of Object.entries(R)) {
    if (key === 'neverTextOn') v.forEach((p, i) => { let fg = p.text, bg = p.background; try { fg = res(p.text); bg = res(p.background); } catch { /* keep the references */ } ruleItem(`neverTextOn.${i}`, 'Never this text on this background', `${fg} on ${bg}`, { group: 'Color rules', sample: 'pair', why: p.why ?? '' }); });
    else if (key === 'fontWeights') ruleItem(key, 'Allowed weights', v.join(', '), { group: 'Type rules' });
    else if (key === 'uppercase') { for (const [k, x] of Object.entries(v)) ruleItem(`uppercase.${k}`, `Uppercase: ${titleCase(k)}`, show(x), { group: 'Type rules' }); }
    else if (key === 'logo') for (const [k, x] of Object.entries(v)) ruleItem(`logo.${k}`, RULE_LABEL[k] ?? titleCase(k), show(x), { group: 'Logo rules' });
    else if (key === 'custom') for (const c of v) ruleItem(`custom.${c.id}`, c.blocking ? 'Rule (blocking)' : 'Rule', c.rule, { section: c.section ? sectionFor(`$extensions.rules.${c.section}`, c.section) : sectionFor(`$extensions.rules.custom.${c.id}`, 'rules') });
    else if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k, x] of Object.entries(v)) ruleItem(`${key}.${k}`, `${titleCase(key)}: ${titleCase(k)}`, show(x), { group: `${titleCase(key)} rules` });
    else ruleItem(key, titleCase(key), show(v), { group: 'Rules' });
  }
  for (const it of items) if (!defs.some((d) => d.id === it.section) && !auto.has(it.section) && !TAIL.some((t) => t.id === it.section)) auto.set(it.section, { id: it.section, title: titleCase(it.section), auto: true });

  // Logos.
  for (const a of manifest.filter((x) => ['logo', 'mark'].includes(x.kind))) {
    const alts = cands.filter((c) => c.kind === 'logo' && !String(c.value).endsWith(String(a.files?.[0]).split('/').pop())).slice(0, 3).map((c) => ({ value: c.value, note: c.role ?? '', url: null }));
    push({ id: `logo__${a.id}`, section: sectionFor('logo'), group: 'Logo files', label: `${a.kind} (${a.on ?? 'light'} ground)`, path: a.files?.[0], kind: 'logo', on: a.on === 'dark' ? 'dark' : 'light', proposed: a.files?.[0], proposedUrl: null, alternatives: alts, confidence: a.confidence ?? 0.7 });
  }

  // Seen in research, not in the system yet: evidence kinds no token or rule cites. Components have their own review.
  const citedKinds = new Set(Object.values(cite).flat().map((id) => at(id)?.kind).filter(Boolean));
  const covered = new Set(['logo', 'image', 'icon', 'component', ...citedKinds]);
  const loose = cands.filter((c) => !c.noise && !covered.has(c.kind));
  for (const kind of [...new Set(loose.map((c) => c.kind))]) {
    const top = loose.filter((c) => c.kind === kind).sort((a, b) => (b.count ?? 0) - (a.count ?? 0));
    for (const c of top.slice(0, 6)) push({ id: `observed__${c.id}`, section: 'observed', group: `${titleCase(kind)} (${top.length} value${top.length > 1 ? 's' : ''} seen)`, label: String(c.role ?? kind).slice(0, 60), path: `evidence.${c.id}`, kind: 'observed', readonly: true, proposed: show(c.value), sample: isHex(String(c.value)) ? 'swatch' : null, evidence: [describe(c)], confidence: c.confidence ?? 0.5 });
  }

  // Within a section: core before semantic before dark before rules, in walk order otherwise.
  const first = new Map(); for (const i of items) if (!first.has(i.section)) first.set(i.section, first.size);
  const rank = (i) => (i.kind === 'observed' || i.kind === 'check' ? 0 : String(i.path).startsWith('semantic.') ? 1 : String(i.path).startsWith('theme.') ? 1 : i.kind === 'rule' ? 3 : 2);
  items.sort((a, b) => first.get(a.section) - first.get(b.section) || rank(a) - rank(b) || a.order - b.order).forEach((i, n) => { i.order = n; });

  const used = new Set(items.map((i) => i.section));
  const sections = [...defs, ...auto.values(), ...TAIL].filter((s, i, a) => used.has(s.id) && a.findIndex((x) => x.id === s.id) === i)
    .map(({ paths: _p, custom: _c, ...s }, i) => ({ preview: null, blurb: '', auto: false, ...s, order: i, decision: 'pending', note: '', count: items.filter((x) => x.section === s.id).length }));
  const cfg = JSON.parse(await readFile(join(root, 'brand.config.json'), 'utf8').catch(() => '{}'));
  const name = cfg.brands?.[0]?.name ?? T.$extensions?.forge?.brand ?? 'Brand';
  const meta = {
    fonts: await brandFonts(root, T), brands: name, title: `${name}: findings review`,
    subtitle: 'Review one section at a time. Approve it or ask for changes, edit any value in place, and add notes to an item or to the whole section. Derived values are marked: confirm them. callsign-flutter applies your choices to tokens.json and records them as decisions.',
    themes: T.theme?.dark ? ['light', 'dark'] : ['light'], createdAt: new Date().toISOString(),
  };
  return { meta, sections, items };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const root = resolve(a.includes('--root') ? a[a.indexOf('--root') + 1] : join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  const out = await buildFindings(root);
  await mkdir(join(root, '.forge'), { recursive: true });
  await writeFile(join(root, '.forge', 'findings.json'), JSON.stringify(out, null, 2) + '\n');
  console.log(`findings: ${out.sections.length} sections, ${out.items.length} items (${out.sections.map((s) => `${s.count} ${s.id}${s.auto ? '*' : ''}`).join(', ')}) -> .forge/findings.json  (* discovered)`);
}

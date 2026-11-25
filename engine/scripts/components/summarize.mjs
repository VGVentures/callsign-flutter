// Component evidence for Phase 3, grouped by type, with each collected style matched to the token that carries it.
// The agent writes components/components.json from this (references/specs.md) and never reads evidence.json whole.
//   - colors match a semantic color role by exact light value, then a palette color, then the nearest role (≈, ΔE < 6);
//   - lengths match semantic spacing/radius/border-width roles, then the core scale (exact, else nearest ≈);
//   - font size + weight match a semantic type role;
//   - shadows match a semantic elevation role by blur and offset.
// A style with no match prints "no token": a token gap or a translation for the findings, never a literal in a spec.
// Usage: node scripts/components/summarize.mjs [--root <repo>] [--type button] [--include-noise] [--json]
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadTokens, makeResolver, leaves } from '../lib/tokens.mjs';
import { deltaE, isHex, normHex } from '../lib/color.mjs';

const COLOR_PROPS = ['backgroundColor', 'color', 'borderColor', 'outlineColor', 'caretColor', 'fill', 'stroke'];
const LENGTH_GROUP = { borderRadius: 'radius', borderWidth: 'border-width', outlineWidth: 'border-width', gap: 'spacing', padding: 'spacing', height: 'spacing', minHeight: 'spacing' };
const TYPE_PROPS = ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing']; // matched together by matchType

/** Index of every token a style can match: { color: [{ref, value}], spacing: [...], ... }, semantic first. */
export function tokenIndex(T) {
  const res = makeResolver(T);
  const idx = { color: [], spacing: [], radius: [], 'border-width': [], type: [], elevation: [] };
  const add = (group, ref, value) => idx[group]?.push({ ref, value });
  for (const [parts, leaf] of leaves(T.semantic ?? {}, ['semantic'])) {
    let v; try { v = res(leaf.$value); } catch { continue; }
    add(parts[1], `{${parts.join('.')}}`, v);
  }
  const coreGroup = { color: 'color', spacing: 'spacing', radius: 'radius', 'border-width': 'border-width', elevation: 'elevation' };
  for (const [parts, leaf] of leaves(T.core ?? {}, ['core'])) if (coreGroup[parts[1]]) add(coreGroup[parts[1]], `{${parts.join('.')}}`, leaf.$value);
  return idx;
}

const px = (s) => { const m = /^(-?[\d.]+)px$/.exec(String(s).trim()); return m ? Number(m[1]) : null; };

/** The best token for one CSS value of one property. Returns { ref, exact, note } or null. */
export function matchStyle(idx, prop, value) {
  const v = String(value ?? '').trim();
  if (!v || v === 'transparent' || v === 'none' || v === 'normal') return { ref: 'none', exact: true };
  if (COLOR_PROPS.includes(prop) || isHex(v)) {
    if (!isHex(v)) return null;
    const hex = normHex(v), alpha = v.length === 9 ? parseInt(v.slice(7), 16) / 255 : 1;
    const note = alpha < 1 ? `alpha ${Math.round(alpha * 100)}%: a state layer or a translucent color` : '';
    const exact = idx.color.filter((t) => isHex(String(t.value)) && normHex(t.value) === hex);
    if (exact.length) return { ref: exact[0].ref, exact: true, note, also: exact.slice(1, 4).map((t) => t.ref) };
    const near = idx.color.filter((t) => isHex(String(t.value))).map((t) => ({ ...t, d: deltaE(t.value, hex) })).sort((a, b) => a.d - b.d)[0];
    return near && near.d < 6 ? { ref: near.ref, exact: false, note: [`ΔE ${near.d.toFixed(1)}`, note].filter(Boolean).join('; ') } : null;
  }
  const group = LENGTH_GROUP[prop];
  if (group) {
    const nums = v.split(/\s+/).map(px);
    if (nums.some((n) => n == null)) return /%$/.test(v) && prop === 'borderRadius' ? matchStyle(idx, prop, '9999px') : null;
    const uniq = [...new Set(nums)];
    const one = (n) => {
      const list = idx[group].filter((t) => typeof t.value === 'number');
      const exact = list.find((t) => t.value === n) ?? (group === 'radius' && n >= 999 ? list.find((t) => t.value >= 999) : null);
      if (exact) return { ref: exact.ref, exact: true };
      const near = list.map((t) => ({ ...t, d: Math.abs(t.value - n) })).sort((a, b) => a.d - b.d)[0];
      return near ? { ref: near.ref, exact: false, note: `${n}px vs ${near.value}` } : null;
    };
    if (uniq.length === 1) return one(uniq[0]);
    // padding "t r b l": report y and x
    const [t, r] = nums;
    const y = one(t), x = one(r);
    return { ref: `y ${y?.ref ?? '?'} · x ${x?.ref ?? '?'}`, exact: !!(y?.exact && x?.exact), note: [y?.note, x?.note].filter(Boolean).join('; ') };
  }
  if (prop === 'boxShadow') {
    const m = /(-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px/.exec(v);
    if (!m) return null;
    const [x, y, blur] = m.slice(1).map(Number);
    if (!x && !y && !blur) {
      const c = matchStyle(idx, 'borderColor', (/#[0-9A-Fa-f]{6,8}/.exec(v) ?? [''])[0]);
      return { ref: c?.ref ?? '?', exact: false, note: ['a spread ring (outline or focus glow), not elevation: draw it as a border or the focus ring', c?.note].filter(Boolean).join('; ') };
    }
    const best = idx.elevation.filter((t) => Array.isArray(t.value) && t.value.length).map((t) => ({ ...t, d: Math.abs(t.value[0].blur - blur) + Math.abs(t.value[0].y - y) + Math.abs(t.value[0].x - x) })).sort((a, b) => a.d - b.d)[0];
    return best ? { ref: best.ref, exact: best.d === 0, note: best.d ? `blur ${blur} y ${y} vs ${best.value[0].blur}/${best.value[0].y}` : '' } : null;
  }
  return undefined; // not a token-bearing property
}

/** A type role for a font size + weight (+ family), exact first. */
export function matchType(idx, styles) {
  const size = px(styles.fontSize), weight = Number(styles.fontWeight);
  if (size == null) return null;
  const family = String(styles.fontFamily ?? '').split(',')[0].replace(/["']/g, '').trim().toLowerCase();
  const scored = idx.type.map((t) => ({ ...t, d: Math.abs(t.value.fontSize - size) * 2 + Math.abs(t.value.fontWeight - weight) / 100 + (family && String(t.value.fontFamily).toLowerCase() !== family ? 3 : 0) })).sort((a, b) => a.d - b.d);
  const best = scored[0];
  return best ? { ref: best.ref, exact: best.d === 0, note: best.d ? `${size}px/${weight} vs ${best.value.fontSize}/${best.value.fontWeight}` : '' } : null;
}

export function summarizeComponents(ev, T, { type = null, includeNoise = false } = {}) {
  const idx = tokenIndex(T);
  const comps = (ev.candidates ?? []).filter((c) => c.kind === 'component' && (includeNoise || !c.noise) && (!type || c.value?.type === type));
  const byType = new Map();
  for (const c of comps) (byType.get(c.value.type) ?? byType.set(c.value.type, []).get(c.value.type)).push(c);
  const out = [];
  for (const [t, list] of [...byType].sort((a, b) => a[0].localeCompare(b[0]))) {
    out.push({
      type: t,
      variants: list.sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).map((c) => {
        const v = c.value;
        const styles = Object.entries(v.default?.styles ?? {}).map(([prop, val]) => ({ prop, value: val, match: matchStyle(idx, prop, val) })).filter((s) => s.match !== undefined);
        const typeRole = matchType(idx, v.default?.styles ?? {});
        const states = Object.fromEntries(Object.entries(v.states ?? {}).map(([st, s]) => [st, { how: s.how, crop: s.crop ?? null, changed: Object.entries(s.changed ?? {}).map(([prop, val]) => ({ prop, value: val, match: matchStyle(idx, prop, val) })).filter((c) => c.match !== undefined) }]));
        return { id: c.id, hint: v.hint ?? '', classes: v.classes ?? [], text: v.text ?? v.label ?? '', count: c.count ?? 1, confidence: c.confidence ?? null, noise: c.noise ?? null, anatomy: v.anatomy ?? [], viewports: v.viewports ?? [], box: v.box ?? null, crop: v.default?.crop ?? null, styles, typeRole, states, unchanged: v.unchanged ?? [], browserDefault: v.browserDefault ?? [], onlyIn: v.onlyIn ?? null, figma: v.figma ?? null };
      }),
    });
  }
  return out;
}

const fmtMatch = (m) => (m == null ? 'no token' : `${m.exact ? '' : '≈ '}${m.ref}${m.also?.length ? ` (also ${m.also.join(', ')})` : ''}${m.note ? ` (${m.note})` : ''}`);
export function formatSummary(groups, core = []) {
  const lines = [];
  for (const g of groups) {
    lines.push(`\n## ${g.type} (${g.variants.length} variant${g.variants.length > 1 ? 's' : ''})`);
    for (const v of g.variants) {
      lines.push(`${v.id}  ${[v.hint, v.classes.join('.'), v.text && `"${v.text.slice(0, 24)}"`].filter(Boolean).join('  ')}  ×${v.count} conf ${v.confidence ?? '-'}${v.noise ? `  NOISE: ${v.noise}` : ''}${v.onlyIn ? `  only in ${v.onlyIn}` : ''}`);
      if (v.anatomy.length) lines.push(`  anatomy: ${v.anatomy.join(', ')}`);
      for (const s of v.styles) lines.push(`  ${s.prop.padEnd(16)} ${String(s.value).slice(0, 40).padEnd(24)} -> ${fmtMatch(s.match)}`);
      if (v.typeRole) lines.push(`  ${'text'.padEnd(16)} ${''.padEnd(24)} -> ${fmtMatch(v.typeRole)}`);
      for (const [st, s] of Object.entries(v.states)) lines.push(`  ${st} (${s.how}): ${s.changed.map((c) => `${c.prop} ${c.value} -> ${fmtMatch(c.match)}`).join('; ') || 'no style change'}`);
      if (v.unchanged.length) lines.push(`  no style for: ${v.unchanged.join(', ')}${v.browserDefault.length ? ` (browser default only: ${v.browserDefault.join(', ')})` : ''}`);
      if (v.crop) lines.push(`  crop: ${v.crop}`);
    }
  }
  if (core.length) {
    const seen = new Set(groups.map((g) => g.type));
    const missing = core.filter((t) => !seen.has(t));
    if (missing.length) lines.push(`\nno evidence (gaps unless found by hand): ${missing.join(', ')}`);
  }
  return lines.join('\n').trim();
}

// The v1 core set (D03), as evidence component types.
export const CORE_TYPES = ['button', 'text-field', 'checkbox', 'radio', 'switch', 'chip', 'badge', 'avatar', 'icon', 'divider', 'card', 'list-tile', 'app-bar', 'bottom-nav', 'dialog', 'sheet', 'toast', 'search-field'];

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const val = (f, d) => (a.includes(f) ? a[a.indexOf(f) + 1] : d);
  const root = resolve(val('--root', join(dirname(fileURLToPath(import.meta.url)), '..', '..')));
  const ev = JSON.parse(await readFile(join(root, 'research', 'evidence.json'), 'utf8'));
  const groups = summarizeComponents(ev, await loadTokens(root), { type: val('--type', null), includeNoise: a.includes('--include-noise') });
  console.log(a.includes('--json') ? JSON.stringify(groups, null, 2) : formatSummary(groups, val('--type', null) ? [] : CORE_TYPES));
}

// Collect component evidence from a public website: candidate buttons, text fields, checkboxes, radios, switches,
// chips, badges, avatars, dividers, cards, list tiles, app bars, bottom nav bars, tabs, dialogs, sheets and toasts.
//
// For every page (at 1440 and 390 wide) it finds candidates by role, tag and class tokens, clusters them by their
// default-state styles (one cluster = one variant), and for each variant records:
//   - default computed styles (colors as #RRGGBB[AA], padding, gap, size, radius, border, shadow, type, transition),
//     ::before/::after styles when they draw something, and a rough anatomy (icon, text, media, heading, action);
//   - hover, focus and pressed, forced through the Chrome DevTools Protocol (CSS.forcePseudoState) with transitions
//     frozen, recorded as the properties that changed;
//   - disabled, selected and error: observed on instances in that state when the site has them, otherwise forced by
//     setting the attribute (disabled, checked, aria-checked/pressed/selected, aria-invalid) and reverting it;
//   - a state that changed only through the browser's own styles (no new author CSS rule matched: a UA disabled
//     color, a UA focus ring) or a pressed state that is just the hover style goes in `unchanged`, the former also in
//     `browserDefault`;
//   - a cropped screenshot of every state that looks different.
// Nothing is clicked, typed or submitted; attributes it sets are reverted before the next read.
// Writes research/<brand>/components-<host>/{components.json, candidates.json, crops/}. Candidates are kind
// "component" (value: see schema/evidence.schema.json $defs.component) plus "spacing" and "size" values read off the
// components (padding, gap, control height) for synthesis.
//
// Usage: node scripts/collect/components.mjs --brand <id> --url <https://...> [--pages 6] [--paths /a,/b]
//        [--viewports 1440,390] [--root <repo>]
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, dirname, resolve, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadPlaywright, gotoSafe, detectChallenge, pickPages } from './web.mjs';

const args = process.argv.slice(2);
const val = (f, d) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
const ROOT = resolve(val('--root', join(dirname(fileURLToPath(import.meta.url)), '..', '..')));

/** The interaction states a component type can show. Only these are tried. */
export const STATES_BY_TYPE = {
  button: ['hover', 'focus', 'pressed', 'disabled'],
  'text-field': ['hover', 'focus', 'disabled', 'error'],
  'search-field': ['hover', 'focus', 'disabled'],
  checkbox: ['hover', 'focus', 'pressed', 'selected', 'disabled'],
  radio: ['hover', 'focus', 'pressed', 'selected', 'disabled'],
  switch: ['hover', 'focus', 'pressed', 'selected', 'disabled'],
  chip: ['hover', 'focus', 'pressed', 'selected', 'disabled'],
  card: ['hover', 'focus', 'pressed'],
  'list-tile': ['hover', 'focus', 'pressed', 'selected'],
  tab: ['hover', 'focus', 'pressed', 'selected'],
  'nav-item': ['hover', 'focus', 'pressed', 'selected'],
};
const MAX_VARIANTS_PER_TYPE = 8;
const MAX_INSTANCES_PER_PAGE = 400;

/** rgb()/rgba() inside any CSS value become #RRGGBB, or #RRGGBBAA when translucent; fully clear becomes transparent. */
export function normalizeColors(v) {
  return String(v).replace(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/g, (_, r, g, b, a) => {
    const alpha = a === undefined ? 1 : a.endsWith('%') ? parseFloat(a) / 100 : parseFloat(a);
    if (alpha === 0) return 'transparent';
    const hex = [r, g, b].map((x) => Math.round(Number(x)).toString(16).padStart(2, '0')).join('').toUpperCase();
    return '#' + hex + (alpha < 1 ? Math.round(alpha * 255).toString(16).padStart(2, '0').toUpperCase() : '');
  });
}

/** Properties whose values differ between two style records. A missing key is the CSS initial ("none"). */
export function diffStyles(a = {}, b = {}) {
  const out = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = JSON.stringify(a[k] ?? 'none'), y = JSON.stringify(b[k] ?? 'none');
    if (x !== y) out[k] = b[k] ?? 'none';
  }
  return out;
}

/** Class tokens that name a state, not a variant: ignored when matching an instance in a state to its variant. */
const STATE_TOKEN = /(^|[-_])(is|has)?[-_]?(disabled|active|selected|checked|current|pressed|focus(ed)?|hover(ed)?|open|invalid|error|on|off)$/i;
export const variantTokens = (classes) => classes.filter((c) => !STATE_TOKEN.test(c));

/** Jaccard overlap of two class lists after dropping state tokens. Two class-less elements of one tag match fully. */
export function classOverlap(a, b) {
  const x = new Set(variantTokens(a)), y = new Set(variantTokens(b));
  if (!x.size && !y.size) return 1;
  const both = [...x].filter((t) => y.has(t)).length;
  return both / new Set([...x, ...y]).size;
}

// ---------------------------------------------------------------------------------------------------------------
// In-page code. Each function is serialized by Playwright, so it must be self-contained.

/** Find candidates, tag each with data-cf-i, and return them with their default-state signature. */
function detectInPage({ max, statesByType }) {
  const VARIANT_WORDS = 'primary|secondary|tertiary|ghost|outline|outlined|link|text|danger|destructive|success|warning|info|sm|md|lg|xl|small|medium|large|filled|solid|plain|elevated|flat|raised|featured|compact|icon|block|full|default|accent|neutral|inverse|light|dark';
  // A class token names a component when it is the name, ends with -name/_name, or is name--modifier or
  // name-<variant word>. "card__title" (a BEM element), "btn-group", "cards" (a list of cards) and "vintage" do not.
  const named = (names) => new RegExp(`^(?:[a-z0-9]+[-_])*(?:${names})(?:--[a-z0-9-]+|[-_](?:${VARIANT_WORDS}))?$`, 'i');
  const T = {
    button: named('btn|button|cta'),
    chip: named('chip|pill|tag'),
    badge: named('badge|counter'),
    avatar: named('avatar'),
    divider: named('divider|separator|rule'),
    card: named('card|tile'),
    'list-tile': named('list-item|list-tile|menu-item|listitem'),
    'app-bar': named('app-bar|appbar|navbar|topbar|top-bar|toolbar|site-header|masthead'),
    'bottom-nav': named('bottom-nav|bottom-navigation|tab-bar|tabbar|bottom-bar'),
    dialog: named('modal|dialog'),
    sheet: named('sheet|bottom-sheet|drawer'),
    toast: named('toast|snackbar|snack-bar'),
    switch: named('switch|toggle'),
  };
  const cls = (el) => (typeof el.className === 'string' ? el.className : el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
  const hasTok = (el, re) => cls(el).some((c) => re.test(c));
  const role = (el) => el.getAttribute('role') ?? '';
  // Visible: on screen at least 4px each way, or a line (a divider) at least 1px thick and 4px long.
  const visible = (el, line = false) => {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    const big = line ? Math.min(r.width, r.height) >= 1 && Math.max(r.width, r.height) > 4 : r.width > 4 && r.height > 4;
    return big && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
  };
  const transparent = (c) => /rgba\([^)]*,\s*0\)$|^transparent$/.test(c);
  const pageBg = getComputedStyle(document.body).backgroundColor;
  const boxy = (el) => {
    const cs = getComputedStyle(el);
    return (!transparent(cs.backgroundColor) && cs.backgroundColor !== pageBg) || parseFloat(cs.borderTopWidth) > 0 || cs.boxShadow !== 'none';
  };
  const inputType = (el) => (el.tagName === 'INPUT' ? (el.getAttribute('type') ?? 'text').toLowerCase() : '');
  const TEXT_INPUTS = ['text', 'email', 'password', 'tel', 'url', 'number', 'date', 'time', 'datetime-local', 'month', 'week'];

  /** [type, why] for one element, or null. Order matters: the first match wins. */
  const classify = (el) => {
    const tag = el.tagName.toLowerCase(), r = role(el), it = inputType(el);
    if (it === 'hidden') return null;
    if (r === 'switch' || (it === 'checkbox' && hasTok(el, T.switch))) return ['switch', r ? 'role=switch' : 'checkbox styled as a switch'];
    if (tag === 'label' && hasTok(el, T.switch) && el.querySelector('input[type=checkbox]')) return ['switch', 'label wrapping a checkbox, switch class'];
    if (it === 'checkbox' || r === 'checkbox') return ['checkbox', it ? 'input[type=checkbox]' : 'role=checkbox'];
    if (it === 'radio' || r === 'radio') return ['radio', it ? 'input[type=radio]' : 'role=radio'];
    if (it === 'search' || r === 'searchbox' || (TEXT_INPUTS.includes(it) && el.closest('[role=search], form[role=search], search'))) return ['search-field', it === 'search' ? 'input[type=search]' : 'inside a search landmark'];
    if (TEXT_INPUTS.includes(it) || tag === 'textarea' || tag === 'select' || r === 'textbox' || r === 'combobox' || el.isContentEditable && el.getAttribute('contenteditable') !== null) return ['text-field', tag === 'input' ? `input[type=${it}]` : tag === 'textarea' || tag === 'select' ? tag : `role=${r || 'textbox'}`];
    if (r === 'tab') return ['tab', 'role=tab'];
    if (hasTok(el, T.chip)) return ['chip', 'chip class'];
    if (tag === 'button' || r === 'button' || ['submit', 'button', 'reset'].includes(it)) return ['button', tag === 'button' ? 'button' : r === 'button' ? 'role=button' : `input[type=${it}]`];
    if (tag === 'a' && hasTok(el, T.button)) return ['button', 'link with a button class'];
    if (tag === 'dialog' || r === 'dialog' || r === 'alertdialog') return ['dialog', tag === 'dialog' ? 'dialog' : `role=${r}`];
    if (r === 'status' || r === 'alert' || hasTok(el, T.toast)) return ['toast', r ? `role=${r}` : 'toast class'];
    if (hasTok(el, T.sheet)) return ['sheet', 'sheet class'];
    if (hasTok(el, T.dialog)) return ['dialog', 'dialog class'];
    if (tag === 'hr' || r === 'separator' || hasTok(el, T.divider)) return ['divider', tag === 'hr' ? 'hr' : r ? 'role=separator' : 'divider class'];
    if (hasTok(el, T.badge)) return ['badge', 'badge class'];
    if (hasTok(el, T.avatar)) return ['avatar', 'avatar class'];
    if (r === 'tablist' || hasTok(el, T['bottom-nav']) || ((tag === 'nav' || r === 'navigation') && ['fixed', 'sticky'].includes(getComputedStyle(el).position) && el.getBoundingClientRect().bottom >= innerHeight - 2 && el.getBoundingClientRect().top > innerHeight / 2)) {
      return [r === 'tablist' && !hasTok(el, T['bottom-nav']) && getComputedStyle(el).position === 'static' ? 'tabs' : 'bottom-nav', r === 'tablist' ? 'role=tablist' : hasTok(el, T['bottom-nav']) ? 'bottom nav class' : 'nav fixed to the bottom of the viewport'];
    }
    if (tag === 'header' || r === 'banner' || hasTok(el, T['app-bar'])) return el.getBoundingClientRect().top < 160 ? ['app-bar', tag === 'header' ? 'header at the top' : r ? 'role=banner' : 'app bar class'] : null;
    if (r === 'listitem' || r === 'menuitem' || r === 'option' || hasTok(el, T['list-tile'])) return ['list-tile', r ? `role=${r}` : 'list item class'];
    if (hasTok(el, T.card)) return ['card', 'card class'];
    if (tag === 'article' && boxy(el)) return ['card', 'article with its own background, border or shadow'];
    if (tag === 'a' && el.closest('[data-cf-type="bottom-nav"], [data-cf-type="tabs"]')) return ['nav-item', 'link inside a bottom nav or tab list'];
    if (tag === 'a') {
      // A link drawn as a button: its own fill or border, padding, a single short line of text.
      const cs = getComputedStyle(el), txt = (el.innerText ?? '').trim();
      if (boxy(el) && parseFloat(cs.paddingLeft) >= 8 && parseFloat(cs.paddingTop) >= 4 && /inline-block|inline-flex|block|flex/.test(cs.display) && txt && txt.length <= 40 && !txt.includes('\n')) return ['button', 'link drawn as a button (fill or border, padding, short text)'];
    }
    return null;
  };

  const LEAF = ['button', 'checkbox', 'radio', 'switch', 'chip', 'text-field', 'search-field', 'tab', 'nav-item', 'badge', 'avatar', 'divider'];
  // A visually hidden native input draws itself through a sibling (input:checked + .box) or its label: read that.
  const lookOf = (el) => {
    const sib = el.nextElementSibling;
    if (sib && visible(sib)) { const r = sib.getBoundingClientRect(); if (r.width >= 8 && r.width <= 80 && r.height >= 8 && r.height <= 80) return sib; }
    return el.closest('label') ?? el;
  };
  const SIG = ['backgroundColor', 'color', 'borderTopColor', 'borderTopWidth', 'borderTopStyle', 'borderTopLeftRadius', 'fontFamily', 'fontSize', 'fontWeight', 'textTransform', 'letterSpacing', 'paddingTop', 'paddingLeft', 'boxShadow', 'backgroundImage'];
  const out = [];
  const seen = new Set();
  let n = 0;
  // Containers before their contents, so nav items can see their bottom nav.
  for (const el of document.querySelectorAll('body *')) {
    if (out.length >= max) break;
    const hit = classify(el);
    if (!hit) continue;
    const [type, why] = hit;
    // A native checkbox or radio is often visually hidden behind a styled label: crop the label instead.
    let shown = el;
    if (!visible(el) && ['checkbox', 'radio', 'switch'].includes(type)) shown = el.closest('label') ?? (el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null) ?? el;
    const isDialog = type === 'dialog' && el.tagName === 'DIALOG';
    if (!visible(shown, type === 'divider') && !isDialog) continue;
    // Skip a candidate inside a control (the input inside a switch label, the span inside a button-like link) or
    // inside a container of its own type. Containers (card, app bar, list tile, dialog...) keep their contents.
    let p = el.parentElement, nested = false;
    while (p) { if (seen.has(p) && (LEAF.includes(p.getAttribute('data-cf-type')) || p.getAttribute('data-cf-type') === type)) { nested = true; break; } p = p.parentElement; }
    if (nested) continue;
    seen.add(el);
    const i = n++;
    el.setAttribute('data-cf-i', String(i));
    el.setAttribute('data-cf-type', type);
    if (shown !== el) { shown.setAttribute('data-cf-crop', String(i)); lookOf(el).setAttribute('data-cf-look', String(i)); }
    const cs = getComputedStyle(el.ownerDocument.querySelector(`[data-cf-look="${i}"]`) ?? el);
    // Only the element's own control counts (a switch label's checkbox included): a card holding a disabled button
    // is not a disabled card. States the type can't show are ignored, so the instance counts as a default one.
    const ctl = el.matches('input, button, select, textarea') ? el : el.tagName === 'LABEL' ? el.querySelector('input') : null;
    const can = statesByType[type] ?? [];
    const state = {
      disabled: can.includes('disabled') && !!(ctl?.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('fieldset:disabled')),
      selected: can.includes('selected') && !!(ctl?.checked || ['true', 'page', 'step', 'location'].includes(el.getAttribute('aria-current') ?? '') || el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-pressed') === 'true' || el.getAttribute('aria-selected') === 'true'),
      error: can.includes('error') && !!(el.getAttribute('aria-invalid') === 'true' || ctl?.getAttribute('aria-invalid') === 'true'),
    };
    const label = (el.labels?.[0]?.innerText ?? el.getAttribute('aria-label') ?? '').trim().slice(0, 60);
    const text = (el.matches('input, textarea, select') ? el.getAttribute('placeholder') ?? el.value ?? '' : el.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const where = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + cls(el).slice(0, 3).map((c) => '.' + c).join('');
    out.push({ i, type, why, tag: el.tagName.toLowerCase(), role: role(el) || undefined, classes: cls(el).slice(0, 8), text, label: label || undefined, where, state, sig: SIG.map((k) => cs[k]).join('|'), hidden: !visible(shown, type === 'divider'), native: el.matches('input[type=checkbox], input[type=radio]') && visible(el) && cs.appearance !== 'none', focusable: el.tabIndex >= 0 && !el.matches('div:not([tabindex]), span:not([tabindex]), li:not([tabindex]), article:not([tabindex])') });
  }
  return out;
}

/** Computed styles of one candidate (compact: initial values left out), its ::before/::after, box and anatomy. */
function readInPage(i) {
  const el = document.querySelector(`[data-cf-look="${i}"]`) ?? document.querySelector(`[data-cf-i="${i}"]`);
  if (!el) return null;
  const cs = getComputedStyle(el);
  const s = {};
  const put = (k, v, skip) => { if (v !== undefined && v !== '' && !(skip ?? []).includes(v)) s[k] = v; };
  put('backgroundColor', cs.backgroundColor, ['rgba(0, 0, 0, 0)']);
  put('backgroundImage', cs.backgroundImage, ['none']);
  put('color', cs.color);
  const sides = ['Top', 'Right', 'Bottom', 'Left'];
  const bw = sides.map((x) => cs[`border${x}Width`]);
  if (bw.some((w) => parseFloat(w) > 0)) {
    put('borderWidth', new Set(bw).size === 1 ? bw[0] : bw.join(' '));
    const bc = sides.map((x) => cs[`border${x}Color`]);
    put('borderColor', new Set(bc).size === 1 ? bc[0] : bc.join(' '));
    put('borderStyle', cs.borderTopStyle);
  }
  const rad = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map((x) => cs[`border${x}Radius`]);
  if (rad.some((r) => parseFloat(r) > 0)) put('borderRadius', new Set(rad).size === 1 ? rad[0] : rad.join(' '));
  const pad = sides.map((x) => cs[`padding${x}`]);
  if (pad.some((p) => parseFloat(p) > 0)) put('padding', pad.join(' '));
  if (/flex|grid/.test(cs.display)) put('gap', cs.rowGap === cs.columnGap ? cs.columnGap : `${cs.rowGap} ${cs.columnGap}`, ['normal', '0px']);
  put('fontFamily', cs.fontFamily);
  put('fontSize', cs.fontSize);
  put('fontWeight', cs.fontWeight);
  put('lineHeight', cs.lineHeight, ['normal']);
  put('letterSpacing', cs.letterSpacing, ['normal', '0px']);
  put('textTransform', cs.textTransform, ['none']);
  put('textDecorationLine', cs.textDecorationLine, ['none']);
  put('boxShadow', cs.boxShadow, ['none']);
  if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) { put('outlineColor', cs.outlineColor); put('outlineWidth', cs.outlineWidth); put('outlineStyle', cs.outlineStyle); put('outlineOffset', cs.outlineOffset, ['0px']); }
  put('opacity', cs.opacity, ['1']);
  put('transform', cs.transform, ['none']);
  put('cursor', cs.cursor, ['auto']);
  if (el.matches('input, textarea')) put('caretColor', cs.caretColor, ['auto']);
  if (el.matches('input[type=checkbox], input[type=radio]')) put('accentColor', cs.accentColor, ['auto']);
  const rect = el.getBoundingClientRect();
  const pseudo = {};
  for (const which of ['::before', '::after']) {
    const p = getComputedStyle(el, which);
    if (!p.content || p.content === 'none' || p.content === 'normal' || p.display === 'none') continue;
    const r = { content: p.content.slice(0, 40), width: p.width, height: p.height };
    if (p.backgroundColor !== 'rgba(0, 0, 0, 0)') r.backgroundColor = p.backgroundColor;
    if (parseFloat(p.borderTopWidth) > 0) { r.borderWidth = p.borderTopWidth; r.borderColor = p.borderTopColor; }
    if (parseFloat(p.borderTopLeftRadius) > 0) r.borderRadius = p.borderTopLeftRadius;
    if (p.transform !== 'none') r.transform = p.transform;
    if (p.boxShadow !== 'none') r.boxShadow = p.boxShadow;
    if (p.left !== 'auto') r.left = p.left;
    if (p.opacity !== '1') r.opacity = p.opacity;
    pseudo[which.slice(2)] = r;
  }
  // Anatomy: what the component is made of, read from its descendants (rough, for the spec's parts list).
  const parts = [];
  const add = (p) => { if (!parts.includes(p)) parts.push(p); };
  for (const d of el.querySelectorAll('*')) {
    if (parts.length >= 8) break;
    const r = d.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    if (d.closest('svg') !== d && d.closest('svg')) continue;
    if (d.matches('svg, i[class*=icon], span[class*=icon], img') && r.width <= 40 && r.height <= 40) add(r.left + r.width / 2 < rect.left + rect.width / 2 ? 'leading-icon' : 'trailing-icon');
    else if (d.matches('img, picture, video') || (d.matches('svg') && r.width > 40)) add('media');
    else if (d.matches('h1, h2, h3, h4, h5, h6, [class*=title]')) add('heading');
    else if (d.matches('button, a, [role=button]')) add('action');
    else if (d.matches('input, select, textarea')) add('control');
    else if (d.matches('p, [class*=desc], [class*=subtitle], [class*=body]')) add('supporting-text');
  }
  if ((el.innerText ?? '').trim() && !parts.length) add('label');
  if (el.matches('input, textarea, select')) { if (el.labels?.length) add('field-label'); if (el.getAttribute('placeholder')) add('placeholder'); if (el.getAttribute('aria-describedby')) add('helper-text'); }
  const tr = cs.transitionDuration && !/^0s(, 0s)*$/.test(cs.transitionDuration) ? { duration: cs.transitionDuration, easing: cs.transitionTimingFunction, property: cs.transitionProperty } : undefined;
  return { styles: s, pseudo: Object.keys(pseudo).length ? pseudo : undefined, box: { width: Math.round(rect.width), height: Math.round(rect.height) }, anatomy: parts, transition: tr };
}

// ---------------------------------------------------------------------------------------------------------------

const clean = (r) => {
  if (!r) return r;
  const styles = Object.fromEntries(Object.entries(r.styles).map(([k, v]) => [k, normalizeColors(v)]));
  const pseudo = r.pseudo && Object.fromEntries(Object.entries(r.pseudo).map(([k, o]) => [k, Object.fromEntries(Object.entries(o).map(([a, v]) => [a, normalizeColors(v)]))]));
  return { ...r, styles, pseudo };
};
const flat = (r) => ({ ...r.styles, ...Object.fromEntries(Object.entries(r.pseudo ?? {}).map(([k, v]) => [`::${k}`, v])) });
const hint = (c) => {
  const words = variantTokens(c.classes).flatMap((t) => t.split(/--|[-_]/)).filter((w) => /^(primary|secondary|tertiary|ghost|outline|outlined|link|text|danger|destructive|success|warning|info|small|large|sm|md|lg|filled|solid|plain|elevated|flat|featured|compact|accent|neutral|inverse)$/i.test(w));
  return words.length ? [...new Set(words.map((w) => w.toLowerCase()))].join(' ') : undefined;
};

export async function collectComponents({ brand, url, pages = 6, paths, viewports = [1440, 390], root = ROOT, log = console.log }) {
  const chromium = await loadPlaywright();
  const host = new URL(url).host.replace(/^www\./, '');
  // Folder names keep to [a-z0-9.-]: a port's colon is not allowed in Windows paths.
  const dir = join(root, 'research', brand, `components-${host.replace(/[^a-z0-9.-]+/gi, '-')}`);
  await rm(dir, { recursive: true, force: true });
  await mkdir(join(dir, 'crops'), { recursive: true });
  const rel = (p) => relative(root, p).split(sep).join('/');
  const sourceId = `${brand}:components:${host}`;
  const browser = await chromium.launch();
  const variants = []; // clusters, in discovery order
  const pageReport = [];
  let source = { id: sourceId, type: 'computed-style', brand, ref: url, status: 'ok' };

  try {
    for (const width of viewports) {
      const ctx = await browser.newContext({ viewport: { width, height: width >= 800 ? 900 : 844 }, deviceScaleFactor: 1, bypassCSP: true, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36 callsign-flutter' });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      const home = await gotoSafe(page, url);
      const blocked = await detectChallenge(page, home);
      if (blocked) {
        source = { ...source, status: 'failed', reason: `the site answered automated browsing with a bot challenge (${blocked}); nothing was collected. Capture it in the requester's own browser with their approval instead.` };
        await ctx.close();
        break;
      }
      const list = paths ? String(paths).split(',').map((p) => p.trim()).filter(Boolean)
        : pickPages(url, await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, weight: a.closest('nav, header') ? 3 : a.closest('footer') ? 2 : 1 }))), pages);
      for (const p of list) {
        const target = new URL(p, url).href;
        const path = new URL(target).pathname;
        try {
          const res = page.url() === target ? null : await gotoSafe(page, target);
          if (res) { const stop = await detectChallenge(page, res); if (stop) throw new Error(`bot challenge (${stop}); page not collected`); }
          await page.waitForTimeout(300);
          const found = await page.evaluate(detectInPage, { max: MAX_INSTANCES_PER_PAGE, statesByType: STATES_BY_TYPE });
          // Freeze transitions and animations so forced states read their end values, and hide the caret.
          await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}' });
          await cdp.send('DOM.enable');
          await cdp.send('CSS.enable');
          const { root: doc } = await cdp.send('DOM.getDocument', { depth: 0 });
          const read = async (i) => clean(await page.evaluate(readInPage, i));
          // The site's own CSS rules (author origin) that match the element read for candidate i, its pseudo-elements
          // and its ancestors (inherited values), plus inline style attributes. A state whose styles changed but matched no new author rule is the
          // browser's default (a UA disabled color, a UA focus ring), not the brand's.
          const authorRules = async (i) => {
            const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: doc.nodeId, selector: `[data-cf-look="${i}"]` }).then((r) => (r.nodeId ? r : cdp.send('DOM.querySelector', { nodeId: doc.nodeId, selector: `[data-cf-i="${i}"]` })));
            if (!nodeId) return new Set();
            const m = await cdp.send('CSS.getMatchedStylesForNode', { nodeId });
            const rules = [...(m.matchedCSSRules ?? []), ...(m.pseudoElements ?? []).flatMap((p) => p.matches ?? []), ...(m.inherited ?? []).flatMap((x) => x.matchedCSSRules ?? [])];
            // Inline style attributes are the site's own too (React and similar set them per state).
            const inline = [m.inlineStyle, ...(m.inherited ?? []).map((x) => x.inlineStyle)].map((st) => st?.cssText?.trim()).filter(Boolean).map((t) => `style="${t}"`);
            return new Set([...rules.filter((r) => r.rule.origin === 'regular').map((r) => r.rule.selectorList.text), ...inline]);
          };
          const crop = async (i, name) => {
            const file = join(dir, 'crops', `${name}.png`);
            const target = page.locator((await page.locator(`[data-cf-crop="${i}"]`).count()) ? `[data-cf-crop="${i}"]` : `[data-cf-i="${i}"]`).first();
            try {
              await target.scrollIntoViewIfNeeded({ timeout: 2000 });
              const b = await target.boundingBox();
              if (!b) return undefined;
              const vp = page.viewportSize();
              const pad = 8;
              const clip = { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad) };
              clip.width = Math.min(vp.width - clip.x, b.width + pad * 2);
              clip.height = Math.min(Math.max(vp.height - clip.y, 1), b.height + pad * 2, 1200);
              if (clip.width < 2 || clip.height < 2) return undefined;
              await page.screenshot({ path: file, clip });
              return rel(file);
            } catch { return undefined; }
          };
          // Force the pseudo-classes on the candidate and, for a hidden input, hover and active also on the label or
          // sibling that draws it (label:hover .box). Focus stays on the control: a forced :focus on a label only
          // shows the browser's own ring.
          const withForced = async (i, classes, fn) => {
            const ids = [];
            const sels = [`[data-cf-i="${i}"]`, ...(classes.includes('focus') ? [] : [`[data-cf-crop="${i}"]`, `[data-cf-look="${i}"]`])];
            for (const sel of sels) {
              const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: doc.nodeId, selector: sel });
              if (nodeId && !ids.includes(nodeId)) ids.push(nodeId);
            }
            for (const nodeId of ids) await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: classes });
            try { return await fn(); } finally { for (const nodeId of ids) await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] }); }
          };
          // Set a state's attributes on the element (or its inner control), read, then put everything back.
          const withAttr = (i, state, fn) => page.evaluate(({ i, state }) => {
            const el = document.querySelector(`[data-cf-i="${i}"]`);
            const ctl = el.matches('input, button, select, textarea') ? el : el.tagName === 'LABEL' ? el.querySelector('input') : null;
            const undo = [];
            // Checking a radio unchecks the rest of its group: remember the whole group so the revert restores it.
            if (ctl?.type === 'radio' && ctl.name) for (const r of document.querySelectorAll(`input[type=radio][name="${CSS.escape(ctl.name)}"]`)) { const was = r.checked; undo.push(() => { r.checked = was; }); }
            const setAttr = (n, k, v) => { if (!n) return; const old = n.getAttribute(k); n.setAttribute(k, v); undo.push(() => (old === null ? n.removeAttribute(k) : n.setAttribute(k, old))); };
            const setProp = (n, k, v) => { if (!n) return; const old = n[k]; n[k] = v; undo.push(() => { n[k] = old; }); };
            if (state === 'disabled') { if (ctl) setProp(ctl, 'disabled', true); setAttr(el, 'aria-disabled', 'true'); }
            if (state === 'selected') {
              if (ctl && 'checked' in ctl && /checkbox|radio/.test(ctl.type)) setProp(ctl, 'checked', true);
              for (const a of ['aria-checked', 'aria-pressed', 'aria-selected']) if (el.hasAttribute(a)) setAttr(el, a, 'true');
              if (!['aria-checked', 'aria-pressed', 'aria-selected'].some((a) => el.hasAttribute(a)) && !(ctl && /checkbox|radio/.test(ctl.type))) setAttr(el, el.matches('a') ? 'aria-current' : 'aria-selected', el.matches('a') ? 'page' : 'true');
            }
            if (state === 'error') setAttr(ctl ?? el, 'aria-invalid', 'true');
            window.__cfUndo = undo;
          }, { i, state }).then(fn).finally(() => page.evaluate(() => { for (const u of (window.__cfUndo ?? []).reverse()) u(); window.__cfUndo = []; }));

          const opened = new Set();
          const open = async (c) => {
            if (c.type === 'dialog' && c.hidden) {
              await page.evaluate((i) => { const d = document.querySelector(`[data-cf-i="${i}"]`); if (d?.tagName === 'DIALOG' && !d.open) { d.show(); document.activeElement?.blur(); } }, c.i);
              opened.add(c.i);
            }
          };
          const close = async (c) => { if (opened.has(c.i)) await page.evaluate((i) => document.querySelector(`[data-cf-i="${i}"]`)?.close(), c.i); };

          const tag = (v, name) => `${v.type}-${v.n}-${name}-${width}`;
          // Read candidate i (already put in the state by the caller) and record what changed against the variant's
          // default. A native checkbox or radio draws its checked mark without any computed-style change, so its
          // selected state is kept with a crop and native: true.
          // A pressed state whose only new rules are the hover ones has no style of its own (the site has no :active).
          const capture = async (v, i, state, how, where) => {
            const now = await read(i);
            if (!now) return;
            const changed = diffStyles(flat(v.base), flat(now));
            const native = v.native && state === 'selected';
            const fresh = [...(await authorRules(i))].filter((r) => !v.rules.has(r));
            if (state === 'hover') v.hoverRules = new Set(fresh);
            const own = state === 'pressed' ? fresh.filter((r) => !v.hoverRules?.has(r)) : fresh;
            if (Object.keys(changed).length && !own.length && !native) {
              if (state !== 'pressed' && !v.browserDefault.includes(state)) v.browserDefault.push(state);
              delete v.states[state];
              if (!v.unchanged.includes(state)) v.unchanged.push(state);
              return;
            }
            if (Object.keys(changed).length || native) {
              v.states[state] = { how, changed, ...(native && !Object.keys(changed).length ? { native: true } : {}), ...(where ? { where } : {}) };
              const file = await crop(i, tag(v, state));
              if (file) v.states[state].crop = file;
              v.unchanged = v.unchanged.filter((s) => s !== state);
            } else if (!v.unchanged.includes(state)) v.unchanged.push(state);
          };

          // 1. Variants: enabled instances in their default state, clustered by signature.
          let newHere = [];
          for (const c of found.filter((x) => !x.state.disabled && !x.state.selected && !x.state.error)) {
            const key = `${c.type}|${c.sig}`;
            let v = variants.find((x) => x.key === key);
            if (v) {
              v.count++;
              if (!v.viewports.includes(width)) v.viewports.push(width);
              if (v.where.length < 3 && !v.where.some((w) => w.startsWith(path + ' '))) v.where.push(`${path} ${c.where}`);
              continue;
            }
            if (variants.filter((x) => x.type === c.type).length >= MAX_VARIANTS_PER_TYPE) continue;
            await open(c);
            const base = await read(c.i);
            if (!base) { await close(c); continue; }
            const rules = await authorRules(c.i);
            v = { rules, browserDefault: [], key, type: c.type, n: variants.filter((x) => x.type === c.type).length + 1, why: c.why, tag: c.tag, role: c.role, classes: c.classes, text: c.text, label: c.label, count: 1, viewports: [width], where: [`${path} ${c.where}`], base, states: {}, unchanged: [], native: c.native, ...(c.hidden ? { opened: true } : {}) };
            v.default = { crop: await crop(c.i, tag(v, 'default')) };
            for (const [state, pseudo] of [['hover', ['hover']], ['focus', ['focus', 'focus-visible']], ['pressed', ['hover', 'active']]]) {
              if (!(STATES_BY_TYPE[c.type] ?? []).includes(state)) continue;
              // Forcing :focus on something that can't take focus only shows the browser's own ring: skip it.
              if (state === 'focus' && !c.focusable) continue;
              await withForced(c.i, pseudo, () => capture(v, c.i, state, 'forced-pseudo'));
            }
            await close(c);
            variants.push(v);
            newHere.push([v, c]);
          }
          // 2. Instances already in a state: attach to the closest variant of the same type and tag.
          for (const c of found.filter((x) => x.state.disabled || x.state.selected || x.state.error)) {
            const state = c.state.disabled ? 'disabled' : c.state.error ? 'error' : 'selected';
            const best = variants.filter((v) => v.type === c.type && v.tag === c.tag).map((v) => [v, classOverlap(v.classes, c.classes)]).sort((a, b) => b[1] - a[1])[0];
            if (!best || best[1] < 0.5) {
              // A state with no enabled twin (e.g. only a disabled button of its kind): record it as its own variant.
              if (variants.filter((x) => x.type === c.type).length >= MAX_VARIANTS_PER_TYPE) continue;
              const base = await read(c.i);
              if (!base) continue;
              const v = { rules: await authorRules(c.i), browserDefault: [], key: `${c.type}|${c.sig}|${state}`, type: c.type, n: variants.filter((x) => x.type === c.type).length + 1, why: c.why, tag: c.tag, role: c.role, classes: c.classes, text: c.text, label: c.label, count: 1, viewports: [width], where: [`${path} ${c.where}`], base, states: {}, unchanged: [], onlyIn: state };
              v.default = { crop: await crop(c.i, tag(v, 'default')) };
              if (!variants.some((x) => x.key === v.key)) variants.push(v);
              continue;
            }
            const v = best[0];
            if (v.states[state]?.how === 'observed') continue;
            await capture(v, c.i, state, 'observed', `${path} ${c.where}`);
          }
          // 3. States the page did not show: force them through attributes on the new variants' own element.
          for (const [v, c] of newHere) {
            for (const state of ['disabled', 'selected', 'error']) {
              if (!(STATES_BY_TYPE[v.type] ?? []).includes(state) || v.states[state]) continue;
              await withAttr(c.i, state, () => capture(v, c.i, state, 'attribute'));
            }
          }
          pageReport.push({ url: target, viewport: width, candidates: found.length, newVariants: newHere.length });
        } catch (e) {
          pageReport.push({ url: target, viewport: width, error: String(e.message ?? e).slice(0, 300) });
        }
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }

  // Ids: stable per type and default-state look, so re-collecting gives the same names.
  const components = variants.map((v) => ({
    id: `${v.type}-${createHash('sha1').update(v.key).digest('hex').slice(0, 6)}`,
    type: v.type, ...(hint(v) ? { hint: hint(v) } : {}), why: v.why, tag: v.tag, ...(v.role ? { role: v.role } : {}),
    classes: v.classes, ...(v.text ? { text: v.text } : {}), ...(v.label ? { label: v.label } : {}),
    count: v.count, viewports: v.viewports.sort((a, b) => b - a), where: v.where,
    box: v.base.box, anatomy: v.base.anatomy,
    default: { styles: v.base.styles, ...(v.base.pseudo ? { pseudo: v.base.pseudo } : {}), ...(v.base.transition ? { transition: v.base.transition } : {}), ...(v.default.crop ? { crop: v.default.crop } : {}) },
    states: v.states, unchanged: v.unchanged, ...(v.browserDefault.length ? { browserDefault: v.browserDefault } : {}), ...(v.native ? { native: true } : {}), ...(v.onlyIn ? { onlyIn: v.onlyIn } : {}), ...(v.opened ? { opened: true } : {}),
  }));
  if (source.status !== 'failed') {
    const errors = pageReport.filter((p) => p.error);
    if (!pageReport.length || errors.length === pageReport.length) source = { ...source, status: 'failed', reason: errors[0]?.error ?? 'no pages collected' };
    else if (errors.length) source = { ...source, status: 'partial', reason: `${errors.length} page(s) failed: ${errors[0].error}`.slice(0, 400) };
    else if (!components.length) source = { ...source, status: 'partial', reason: 'no component candidates found on the pages collected' };
  }

  const candidates = [];
  for (const c of components) {
    const { id, count, where, ...value } = c;
    candidates.push({ kind: 'component', value: { id, ...value }, brand, role: `component ${c.type}${c.hint ? ` (${c.hint})` : ''}`, count, sourceType: 'computed-style', sources: where.map((w, k) => ({ source: sourceId, where: w, ...(k === 0 && c.default.crop ? { screenshot: c.default.crop } : {}) })) });
    // Measurements for synthesis: padding and gap as spacing, control height as size.
    const s = c.default.styles;
    const px = (v) => (/^-?[\d.]+px$/.test(v) ? v : null);
    if (s.padding) {
      const [t, r, b, l] = s.padding.split(' ');
      for (const [axis, v] of [['padding-y', t === b ? t : null], ['padding-x', r === l ? r : null]]) if (px(v) && parseFloat(v) > 0) candidates.push({ kind: 'spacing', value: v, brand, role: `${c.type} ${axis}`, count, sourceType: 'computed-style', sources: [{ source: sourceId, where: where[0] }] });
    }
    if (px(s.gap ?? '')) candidates.push({ kind: 'spacing', value: s.gap, brand, role: `${c.type} gap`, count, sourceType: 'computed-style', sources: [{ source: sourceId, where: where[0] }] });
    if (['button', 'text-field', 'search-field', 'chip', 'list-tile', 'app-bar', 'bottom-nav'].includes(c.type) && c.box?.height) candidates.push({ kind: 'size', value: `${c.box.height}px`, brand, role: `${c.type} height`, count, sourceType: 'computed-style', sources: [{ source: sourceId, where: where[0] }] });
  }
  const summary = { $generated: 'scripts/collect/components.mjs', source, pages: pageReport, components };
  await writeFile(join(dir, 'components.json'), JSON.stringify(summary, null, 2) + '\n');
  await writeFile(join(dir, 'candidates.json'), JSON.stringify({ source, candidates }, null, 2) + '\n');
  const byType = components.reduce((o, c) => ((o[c.type] = (o[c.type] ?? 0) + 1), o), {});
  log(`components ${host}: ${source.status}${source.reason ? ` (${source.reason})` : ''}, ${components.length} variant(s): ${Object.entries(byType).map(([t, n]) => `${t} ${n}`).join(', ') || 'none'} -> ${rel(dir)}`);
  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const brand = val('--brand'), url = val('--url');
  if (!brand || !url) { console.error('Usage: components.mjs --brand <id> --url <url> [--pages 6] [--paths /a,/b] [--viewports 1440,390] [--root <repo>]'); process.exit(2); }
  try {
    const r = await collectComponents({ brand, url, pages: Number(val('--pages', 6)), paths: val('--paths'), viewports: String(val('--viewports', '1440,390')).split(',').map(Number) });
    process.exit(r.source.status === 'failed' ? 1 : 0);
  } catch (e) { console.error(e.message); process.exit(1); }
}

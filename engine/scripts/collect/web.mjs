// Collect design evidence from a public website (or a page you can reach without logging in).
// Picks up to N same-origin pages, then for each: full-page screenshots (1440 + 390), computed styles of key
// components, :root custom properties, stylesheets (classified by the CMS adapter), loaded fonts, logo candidates,
// and a discovery sweep over every visible element for anything systematic the component selectors miss (motion,
// gradients, filters, blend modes, opacity), plus @keyframes and reduced-motion support from the stylesheets.
// Writes research/<brand>/web-<host>/{pages.json, styles.json, candidates.json, screens/, assets/}.
//
// Usage: node scripts/collect/web.mjs --brand <id> --url <https://...> [--pages 6] [--adapter auto|wordpress|...]
//        [--root <repo>] [--paths /a,/b]   (--paths overrides automatic page picking)
import { mkdir, writeFile } from 'node:fs/promises';
import { join, dirname, resolve, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pickAdapter, selectorsFor, cookieSelectorsFor, GENERIC_NOISE_FONTS } from '../adapters/index.mjs';
import { isHex, normHex } from '../lib/color.mjs';

const args = process.argv.slice(2);
const val = (f, d) => (args.includes(f) ? args[args.indexOf(f) + 1] : d);
const ROOT = resolve(val('--root', join(dirname(fileURLToPath(import.meta.url)), '..', '..')));

export async function loadPlaywright() {
  try { return (await import('playwright')).chromium; }
  catch { throw new Error('Playwright is not installed. Run: npm install && npx playwright install chromium'); }
}

// Convert any CSS color the browser returns (rgb/rgba) to hex; skip transparent.
export function cssColorToHex(c) {
  if (!c) return null;
  if (isHex(c)) return normHex(c);
  const m = c.match(/rgba?\(\s*(\d+)[, ]+(\d+)[, ]+(\d+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/);
  if (!m) return null;
  const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  if (a < 0.5) return null;
  return '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join('').toUpperCase();
}

// First item of a comma list, ignoring commas inside parentheses (cubic-bezier(0.2, 0, 0, 1)).
export const firstOf = (v) => String(v ?? '').split(/,(?![^(]*\))/)[0].trim();

// Rank same-origin links: nav/header/footer first, distinct first path segment, skip legal/login/feeds/files.
export function pickPages(home, links, n) {
  const origin = new URL(home).origin;
  const SKIP = /\/(wp-admin|wp-login|login|signin|sign-in|cart|checkout|account|privacy|terms|legal|cookie|feed|tag|category|author|search)(\/|$)|\.(pdf|jpg|png|zip|xml)$|#/i;
  const homePath = new URL(home).pathname || '/';
  const norm = (p) => p.replace(/\/+$/, '') || '/';
  const seen = new Set([norm(homePath), '/']);
  const firstSeg = new Set();
  const out = [homePath];
  for (const l of links.sort((a, b) => b.weight - a.weight)) {
    let u;
    try { u = new URL(l.href, home); } catch { continue; }
    if (u.origin !== origin || SKIP.test(u.pathname) || seen.has(norm(u.pathname))) continue;
    const seg = u.pathname.split('/').filter(Boolean)[0] ?? '';
    if (firstSeg.has(seg) && out.length < n - 1) continue;
    seen.add(norm(u.pathname)); firstSeg.add(seg); out.push(u.pathname);
    if (out.length >= n) break;
  }
  return out;
}

/**
 * Navigate without hanging: sites with analytics beacons or long polling never reach "networkidle". Wait for the DOM,
 * then give load and network a bounded chance to settle. Returns the main response.
 */
export async function gotoSafe(page, url) {
  const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForLoadState('load', { timeout: 10000 }).catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
  return res;
}

/**
 * Is this page a bot challenge or block page rather than the site? Returns a short reason, or null.
 * A challenge page has its own colors, fonts and logo: collecting it would poison the evidence. The collector stops
 * and says so; it never tries to get past the challenge.
 */
export async function detectChallenge(page, response) {
  const status = response?.status?.() ?? 200;
  const seen = await page.evaluate(() => {
    const text = (document.body?.innerText ?? '').replace(/\s+/g, ' ').trim();
    const marker = ['#challenge-form', '#challenge-running', '.cf-turnstile', 'iframe[src*="challenges."]', '#px-captcha', 'iframe[src*="captcha"]', '[class*="captcha"]', '#recaptcha', '.g-recaptcha', '.h-captcha']
      .find((sel) => document.querySelector(sel));
    return { title: document.title ?? '', text: text.slice(0, 600), length: text.length, marker: marker ?? null, links: document.querySelectorAll('a[href]').length };
  }).catch(() => null);
  if (!seen) return null;
  const phrase = /just a moment|checking your browser|verify(ing)? (that )?you are (a )?human|are you a robot|attention required|access denied|unusual traffic|enable javascript and cookies to continue|request blocked|pardon our interruption/i;
  const thin = seen.length < 600 && seen.links < 5; // a real page has content and navigation
  if (seen.marker && thin) return `challenge widget ${seen.marker}`;
  if (thin && (phrase.test(seen.title) || phrase.test(seen.text))) return `block page "${(seen.title || seen.text).slice(0, 60)}"`;
  if ([401, 403, 429, 503].includes(status) && thin) return `HTTP ${status} with no site content`;
  return null;
}

export async function collectWeb({ brand, url, pages = 6, adapter: forced, paths, root = ROOT, log = console.log }) {
  const chromium = await loadPlaywright();
  const host = new URL(url).host.replace(/^www\./, '');
  // Folder names keep to [a-z0-9.-]: a port's colon is not allowed in Windows paths.
  const dir = join(root, 'research', brand, `web-${host.replace(/[^a-z0-9.-]+/gi, '-')}`);
  await mkdir(join(dir, 'screens'), { recursive: true });
  await mkdir(join(dir, 'assets'), { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36 callsign-flutter' });
  const page = await ctx.newPage();
  const origin = new URL(url).origin;

  // Home first: detect adapter and pick pages.
  const sourceId0 = `${brand}:web:${host}`;
  const home = await gotoSafe(page, url);
  const blocked = await detectChallenge(page, home);
  if (blocked) {
    // Fail fast with a clear reason. No retries with a different browser identity: that is evasion, not collection.
    await browser.close();
    const reason = `the site answered automated browsing with a bot challenge (${blocked}); nothing was collected. Capture it in the requester's own browser with their approval instead.`;
    const summary = { source: { id: sourceId0, type: 'computed-style', brand, ref: url, status: 'failed', reason }, pages: [], stylesheets: [], logos: [] };
    await writeFile(join(dir, 'pages.json'), JSON.stringify(summary, null, 2));
    await writeFile(join(dir, 'candidates.json'), JSON.stringify({ source: summary.source, candidates: [] }, null, 2));
    log(`web ${host}: blocked: ${reason}`);
    return summary;
  }
  const signals = await page.evaluate(() => ({
    html: document.documentElement.outerHTML.slice(0, 400000),
    generator: document.querySelector('meta[name="generator"]')?.content ?? '',
    classes: [...new Set([...document.querySelectorAll('[class]')].flatMap((e) => String(e.className).split(/\s+/)).filter(Boolean))].slice(0, 4000),
    links: [...document.querySelectorAll('a[href]')].map((a) => ({ href: a.href, weight: a.closest('nav, header') ? 3 : a.closest('footer') ? 2 : 1 })),
  }));
  const { adapter, score } = pickAdapter({ ...signals, classes: new Set(signals.classes) }, forced && forced !== 'auto' ? forced : undefined);
  const SEL = selectorsFor(adapter);
  const list = paths ? paths.split(',').map((p) => p.trim()) : pickPages(url, signals.links, pages);
  log(`web ${host}: adapter ${adapter.id} (${score.toFixed(2)}), pages ${list.join(' ')}`);

  const pagesOut = [];
  const tallies = {};
  const tally = (kind, value, role, where) => {
    if (value == null || value === '') return;
    const k = `${kind}|${value}|${role}`;
    (tallies[k] ??= { kind, value, role, count: 0, where: new Set() }).count++;
    if (where && tallies[k].where.size < 3) tallies[k].where.add(where);
  };
  const stylesheets = new Map();
  const logoUrls = new Map();
  const rootVars = {};
  const declaredSeen = new Set();
  const declaredTally = [];

  for (const [i, p] of list.entries()) {
    const target = new URL(p, url).href;
    try {
      if (i > 0 || page.url() !== target) {
        const res = await gotoSafe(page, target);
        const stop = await detectChallenge(page, res);
        if (stop) throw new Error(`bot challenge (${stop}); page not collected`);
      }
      for (const s of cookieSelectorsFor(adapter)) await page.locator(s).first().click({ timeout: 800 }).catch(() => {});
      await page.waitForTimeout(600);
      const slug = (new URL(target).pathname.replace(/\/$/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home').slice(0, 60);
      const desktop = `screens/${slug}-1440.png`;
      await page.screenshot({ path: join(dir, desktop), fullPage: true }).catch(() => {});
      const data = await page.evaluate((SEL) => {
        const pick = (el) => {
          const cs = getComputedStyle(el);
          return { color: cs.color, bg: cs.backgroundColor, border: cs.borderTopColor, borderW: cs.borderTopWidth, font: cs.fontFamily, size: cs.fontSize, weight: cs.fontWeight, lh: cs.lineHeight, ls: cs.letterSpacing, transform: cs.textTransform, radius: cs.borderTopLeftRadius, shadow: cs.boxShadow, pad: cs.padding, trDur: cs.transitionDuration, trEase: cs.transitionTimingFunction, trProp: cs.transitionProperty, anim: cs.animationName, animDur: cs.animationDuration, bgImg: cs.backgroundImage, text: (el.innerText || el.value || '').trim().slice(0, 60) };
        };
        const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4; };
        const out = {};
        for (const [role, sel] of Object.entries(SEL)) {
          try { out[role] = [...document.querySelectorAll(sel)].filter(visible).slice(0, 40).map(pick); } catch { out[role] = []; }
        }
        out.bodyBox = pick(document.body);
        // Discovery sweep: values that differ from the browser default on any visible element.
        const sweep = [];
        const first = (v) => String(v ?? '').split(/,(?![^(]*\))/)[0].trim();
        const label = (el) => (el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/)[0] : '')).slice(0, 40);
        for (const el of [...document.querySelectorAll('body *')].slice(0, 4000)) {
          if (!visible(el)) continue;
          const cs = getComputedStyle(el);
          const add = (kind, value) => { if (value) sweep.push({ kind, value: value.slice(0, 200), at: label(el) }); };
          if (cs.transitionDuration && !/^0s(, 0s)*$/.test(cs.transitionDuration)) {
            add('motion-duration', first(cs.transitionDuration));
            add('motion-easing', first(cs.transitionTimingFunction));
            add('transition', cs.transitionProperty.split(',').map((x) => x.trim()).slice(0, 3).join(', '));
          }
          if (cs.animationName && cs.animationName !== 'none') { add('animation', cs.animationName); add('motion-duration', first(cs.animationDuration)); }
          if (/gradient\(/.test(cs.backgroundImage)) add('gradient', cs.backgroundImage);
          if (cs.filter && cs.filter !== 'none') add('filter', cs.filter);
          if (cs.backdropFilter && cs.backdropFilter !== 'none') add('backdrop-filter', cs.backdropFilter);
          if (cs.mixBlendMode && cs.mixBlendMode !== 'normal') add('blend-mode', cs.mixBlendMode);
          if (cs.opacity && cs.opacity !== '1' && Number(cs.opacity) > 0) add('opacity', cs.opacity);
        }
        out.sweep = sweep;
        const vars = {};
        for (const sheet of document.styleSheets) {
          let rules; try { rules = sheet.cssRules; } catch { continue; }
          for (const r of rules) if (r.selectorText && /(^|,)\s*(:root|html|body)\s*(,|$)/.test(r.selectorText)) for (const prop of r.style) if (prop.startsWith('--')) vars[prop] = r.style.getPropertyValue(prop).trim();
        }
        const sheets = [...document.styleSheets].map((s) => { let n = 0; try { n = s.cssRules.length; } catch {} return { href: s.href, rules: n }; });
        // Color and font declarations per stylesheet (authored-CSS evidence), capped per sheet.
        const declared = [];
        const PROPS = ['color', 'background-color', 'border-top-color', 'fill', 'stroke', 'font-family'];
        for (const sheet of document.styleSheets) {
          let rules; try { rules = sheet.cssRules; } catch { continue; }
          let n = 0;
          const walk = (list) => { for (const r of list) {
            if (n > 1500) return;
            if (r.cssRules && !r.style) { walk(r.cssRules); continue; }
            if (!r.style) continue;
            for (const prop of PROPS) { const v = r.style.getPropertyValue(prop); if (v && !v.includes('var(')) { declared.push({ href: sheet.href ?? 'inline', prop, value: v.trim(), sel: (r.selectorText ?? '').slice(0, 80) }); n++; } }
            const bg = r.style.getPropertyValue('background'); if (bg && /#|rgb/.test(bg)) { declared.push({ href: sheet.href ?? 'inline', prop: 'background', value: bg.trim(), sel: (r.selectorText ?? '').slice(0, 80) }); n++; }
          } };
          walk(rules);
        }
        // Motion as authored: @keyframes names, reduced-motion support, smooth scrolling.
        const motion = { keyframes: [], reducedMotion: false, smoothScroll: getComputedStyle(document.documentElement).scrollBehavior === 'smooth' };
        const walkM = (list, href) => { for (const r of list) {
          if (r.type === CSSRule.KEYFRAMES_RULE) motion.keyframes.push({ name: r.name, href: href ?? 'inline' });
          else if (r.media && /prefers-reduced-motion/.test(r.media.mediaText)) motion.reducedMotion = true;
          if (r.cssRules) walkM(r.cssRules, href);
        } };
        for (const sheet of document.styleSheets) { try { walkM(sheet.cssRules, sheet.href); } catch { /* cross-origin */ } }
        const fonts = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => ({ family: f.family.replace(/['"]/g, ''), weight: f.weight, style: f.style }));
        const imgs = [...document.querySelectorAll('header img, [class*="logo"] img, img[class*="logo"], img[alt*="logo" i], footer img, a[href="/"] img')].map((im) => ({ src: im.currentSrc || im.src, alt: im.alt, w: im.naturalWidth, h: im.naturalHeight, inHeader: !!im.closest('header'), inFooter: !!im.closest('footer'), inHomeLink: !!im.closest('a[href="/"], a[href="./"]') }));
        const svgs = [...document.querySelectorAll('header a svg, [class*="logo"] svg')].slice(0, 3).map((s) => s.outerHTML.slice(0, 20000));
        const icons = [...document.querySelectorAll('link[rel*="icon"], meta[property="og:image"]')].map((l) => ({ src: l.href || l.content, rel: l.rel || l.getAttribute('property') }));
        const meta = { title: document.title, description: document.querySelector('meta[name="description"]')?.content ?? '', ogDescription: document.querySelector('meta[property="og:description"]')?.content ?? '', headings: [...document.querySelectorAll('h1, h2')].map((h) => h.innerText.trim()).filter(Boolean).slice(0, 12) };
        return { out, vars, sheets, declared, fonts, imgs, svgs, icons, meta, motion };
      }, SEL);
      await ctx.newPage().then(async (m) => {
        await m.setViewportSize({ width: 390, height: 844 });
        await m.goto(target, { waitUntil: 'load', timeout: 45000 }).catch(() => {});
        await m.screenshot({ path: join(dir, `screens/${slug}-390.png`), fullPage: true }).catch(() => {});
        await m.close();
      });

      for (const [role, els] of Object.entries(data.out)) {
        if (!Array.isArray(els) || role === 'sweep') continue;
        for (const e of els) {
          const where = `${new URL(target).pathname} ${role}`;
          tally('color', cssColorToHex(e.color), `${role}-text`, where);
          tally('color', cssColorToHex(e.bg), `${role}-bg`, where);
          if (parseFloat(e.borderW) > 0) tally('color', cssColorToHex(e.border), `${role}-border`, where);
          tally('font-family', e.font.split(',')[0].replace(/['"]/g, '').trim(), role, where);
          tally('font-size', e.size, role, where);
          tally('font-weight', e.weight, role, where);
          if (e.radius !== '0px') tally('radius', e.radius, role, where);
          if (e.shadow !== 'none') tally('shadow', e.shadow, role, where);
          if (e.transform !== 'none') tally('rule', `text-transform:${e.transform}`, role, where);
          if (e.lh && e.lh !== 'normal') tally('line-height', e.lh, role, where);
          if (e.ls && e.ls !== 'normal' && e.ls !== '0px') tally('letter-spacing', e.ls, role, where);
          if (parseFloat(e.borderW) > 0) tally('border-width', e.borderW, role, where);
          if (e.trDur && !/^0s(, 0s)*$/.test(e.trDur)) { tally('motion-duration', firstOf(e.trDur), role, where); tally('motion-easing', firstOf(e.trEase), role, where); }
          if (e.anim && e.anim !== 'none') tally('animation', e.anim, role, where);
          if (/gradient\(/.test(e.bgImg ?? '')) tally('gradient', e.bgImg, role, where);
        }
      }
      tally('color', cssColorToHex(data.out.bodyBox.bg), 'page-bg', new URL(target).pathname);
      for (const x of data.out.sweep ?? []) tally(x.kind, x.value, 'sweep', `${new URL(target).pathname} ${x.at}`);
      for (const k of data.motion.keyframes) tally('keyframes', k.name, 'css @keyframes', k.href === 'inline' ? 'inline' : new URL(k.href).pathname);
      if (data.motion.reducedMotion) tally('rule', 'honors prefers-reduced-motion', 'css @media', new URL(target).pathname);
      if (data.motion.smoothScroll) tally('rule', 'scroll-behavior: smooth', 'html', new URL(target).pathname);
      for (const s of data.sheets) if (s.href) stylesheets.set(s.href, { href: s.href, rules: s.rules, kind: adapter.classifyStylesheet(s.href, origin) });
      for (const d of data.declared) {
        const key = `${d.href}|${d.prop}|${d.value}|${d.sel}`;
        if (declaredSeen.has(key)) continue;
        declaredSeen.add(key);
        const sheetKind = d.href === 'inline' ? 'authored' : adapter.classifyStylesheet(d.href, origin);
        const values = d.prop === 'font-family' ? [d.value.split(',')[0].replace(/['"]/g, '').trim()].filter((f) => f && !/^(inherit|initial|unset|revert|revert-layer|var\(.*)$/i.test(f)) : (d.value.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) ?? []).map(cssColorToHex).filter(Boolean);
        for (const v of values) declaredTally.push({ kind: d.prop === 'font-family' ? 'font-family' : 'color', value: v, sheetKind, where: `${d.href === 'inline' ? 'inline' : new URL(d.href).pathname} ${d.sel}`, prop: d.prop });
      }
      Object.assign(rootVars, data.vars);
      for (const im of data.imgs) if (im.src && !logoUrls.has(im.src)) logoUrls.set(im.src, im);
      for (const ic of data.icons) if (ic.src && !logoUrls.has(ic.src)) logoUrls.set(ic.src, { src: ic.src, rel: String(ic.rel) });
      for (const f of data.fonts) tally('font-family', f.family, 'loaded-font', `weight ${f.weight}`);
      pagesOut.push({ url: target, screenshot: desktop, mobile: `screens/${slug}-390.png`, meta: data.meta, svgLogos: data.svgs.length });
      data.svgs.forEach((svg, k) => writeFile(join(dir, 'assets', `inline-logo-${slug}-${k}.svg`), svg));
    } catch (e) {
      pagesOut.push({ url: target, error: String(e.message ?? e) });
    }
  }

  // Download logo candidates (never modified; synthesis decides which are logos).
  const assets = [];
  for (const [src, info] of logoUrls) {
    if (assets.length >= 24) break;
    try {
      const res = await ctx.request.get(src, { timeout: 20000 });
      if (!res.ok()) continue;
      const buf = await res.body();
      const ext = (extname(new URL(src).pathname) || '.' + (res.headers()['content-type'] ?? 'bin').split('/').pop().split(';')[0]).slice(0, 6);
      const name = `${assets.length.toString().padStart(2, '0')}-${(new URL(src).pathname.split('/').pop() || 'asset').replace(/[^a-z0-9.-]+/gi, '-').slice(0, 50)}`.replace(/(\.[a-z0-9]+)?$/i, ext);
      await writeFile(join(dir, 'assets', name), buf);
      assets.push({ file: `assets/${name}`, src, ...info });
    } catch { /* skip unreachable assets */ }
  }
  await browser.close();

  // Partial evidence for merge-evidence.mjs.
  const noiseColors = new Set(adapter.noiseColors.map((h) => h.toUpperCase()));
  const noiseFonts = new Set([...adapter.noiseFonts, ...GENERIC_NOISE_FONTS].map((f) => f.toLowerCase()));
  // Values declared only in plugin/theme/framework stylesheets (never in authored CSS) are third-party, even when
  // they show up in computed styles (e.g. a widget's button).
  const declaredBy = (kind, v) => new Set(declaredTally.filter((d) => d.kind === kind && String(d.value).toLowerCase() === String(v).toLowerCase()).map((d) => d.sheetKind));
  const thirdPartyOnly = (kind, v) => { const k = declaredBy(kind, v); return k.size > 0 && !k.has('authored'); };
  const sourceId = `${brand}:web:${host}`;
  const candidates = Object.values(tallies).map((t) => ({
    kind: t.kind, value: t.value, brand, role: t.role, count: t.count,
    ...(t.kind === 'color' && noiseColors.has(String(t.value).toUpperCase()) ? { noise: `${adapter.id} default color` }
      : t.kind === 'color' && thirdPartyOnly('color', t.value) ? { noise: 'declared only by third-party stylesheets' }
      : t.kind === 'font-family' && noiseFonts.has(String(t.value).toLowerCase()) ? { noise: `${adapter.id} default or fallback font` }
      : t.kind === 'font-family' && thirdPartyOnly('font-family', t.value) ? { noise: 'declared only by third-party stylesheets' } : {}),
    sources: [{ source: sourceId, where: [...t.where].join('; ') }],
    sourceType: 'computed-style',
  }));
  // Authored-CSS declarations: one candidate per value per stylesheet kind; non-authored sheets are noise.
  const dAgg = new Map();
  for (const d of declaredTally) {
    const k = `${d.kind}|${d.value}|${d.sheetKind}`;
    const m = dAgg.get(k) ?? { ...d, count: 0, where: [] };
    m.count++; if (m.where.length < 3) m.where.push(d.where);
    dAgg.set(k, m);
  }
  for (const d of dAgg.values()) {
    const fromNoiseSheet = d.sheetKind !== 'authored';
    const noise = fromNoiseSheet ? `${d.sheetKind} stylesheet (${adapter.id})` : d.kind === 'color' && noiseColors.has(d.value) ? `${adapter.id} default color` : d.kind === 'font-family' && noiseFonts.has(d.value.toLowerCase()) ? `${adapter.id} default or fallback font` : null;
    candidates.push({ kind: d.kind, value: d.value, brand, role: `css ${d.prop}`, count: d.count, ...(noise ? { noise } : {}), sources: [{ source: sourceId, where: d.where.join('; ') }], sourceType: 'authored-css' });
  }
  for (const [name, v] of Object.entries(rootVars)) {
    const hex = cssColorToHex(v) ?? (isHex(v) ? normHex(v) : null);
    const isGlobal = adapter.globalVarPattern?.test(name);
    if (hex) candidates.push({ kind: 'color', value: hex, brand, role: `var ${name}`, count: 1, sources: [{ source: sourceId, where: `:root ${name}` }], sourceType: 'authored-css', ...(isGlobal ? { global: true } : {}) });
  }
  for (const a of assets) candidates.push({ kind: 'logo', value: a.file, brand, role: a.inHeader ? 'header' : a.inFooter ? 'footer' : a.rel ?? 'image', count: 1, sources: [{ source: sourceId, where: a.src }], sourceType: 'authored-css' });

  const summary = { source: { id: sourceId, type: 'computed-style', brand, ref: url, adapter: adapter.id, status: pagesOut.some((p) => !p.error) ? (pagesOut.some((p) => p.error) ? 'partial' : 'ok') : 'failed' }, pages: pagesOut, stylesheets: [...stylesheets.values()], rootVars, assets };
  await writeFile(join(dir, 'pages.json'), JSON.stringify(summary, null, 2));
  await writeFile(join(dir, 'candidates.json'), JSON.stringify({ source: summary.source, candidates }, null, 2));
  log(`web ${host}: ${pagesOut.length} page(s), ${candidates.length} candidates, ${assets.length} asset(s) -> ${dir}`);
  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const brand = val('--brand'), url = val('--url');
  if (!brand || !url) { console.error('Usage: web.mjs --brand <id> --url <url> [--pages 6] [--adapter auto] [--paths /a,/b] [--root <repo>]'); process.exit(2); }
  try { await collectWeb({ brand, url, pages: Number(val('--pages', 6)), adapter: val('--adapter'), paths: val('--paths') }); }
  catch (e) { console.error(e.message); process.exit(1); }
}

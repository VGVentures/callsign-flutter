// Build the visual review (Phase 5): each built component's golden renders next to the evidence crops it was specified
// from. Output: .forge/visual-review.json = { meta, components, uploads }.
//   1. Renders platform goldens (real text rendering, EditableText colors; D40) into
//      packages/<pkg>/test/src/widgets/goldens/<platform>/ with
//      `flutter test --update-goldens --dart-define=CALLSIGN_PLATFORM_GOLDENS=true test/src/widgets`. They are
//      git-ignored; the committed CI goldens are untouched. Skip with --no-render to reuse the last render.
//   2. Per spec: its goldens (fixed names from references/testing.md: <brand>_<id>_states_<theme>, _sizes_x<scale>,
//      _x2.0), platform and CI paths; the crops of every evidence id it cites (default and each state).
//   3. Automatic findings the reviewer should look at first: a missing CI golden for a theme or for sizes, a widget
//      that is not built, and containers that can't be told from the page (background = surface, no border, and a
//      shadow too faint to see against the surface) per theme.
// The reviewer writes: decision (match | fix | gap) and note per component. Apply with scripts/review/apply-visual.mjs.
// Usage: node scripts/review/visual.mjs [--root <repo>] [--no-render]
import { readFile, writeFile, mkdir, access, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadTokens, makeResolver, themeIds } from '../lib/tokens.mjs';
import { contrast, toHex } from '../lib/color.mjs';
import { loadRedirects, resolveId } from '../lib/evidence.mjs';
import { pascal } from '../lib/schema.mjs';

const exists = (p) => access(p).then(() => true, () => false);
export const PLATFORM_DIR = { darwin: 'macos', linux: 'linux', win32: 'windows' };

// '#RRGGBBAA' (or #RRGGBB) blended over an opaque background, as a shadow's darkest pixel would be at most.
export function over(fg, bg) {
  const p = (h) => { const x = h.replace('#', ''); return [0, 2, 4, 6].map((i) => (x.length >= i + 2 ? parseInt(x.slice(i, i + 2), 16) / 255 : 1)); };
  const [r, g, b, a] = p(fg);
  const [R, G, B] = p(bg);
  return toHex([r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)]);
}

// Containers that disappear into the page in a theme: background is the page surface, no border, and no shadow that
// shows (its color over the surface is under 1.1:1 against the surface). Returns [{ variant, part, theme, why }].
export function invisibleContainers(c, T) {
  const res = makeResolver(T);
  const out = [];
  const val = (ref, th) => { if (!ref || ref === 'none') return null; try { return res(ref, th); } catch { return null; } };
  for (const [vid, v] of Object.entries(c.variants ?? {})) {
    const merged = { ...(c.tokens ?? {}), ...(v.tokens ?? {}) };
    const parts = new Set(Object.keys(merged).filter((k) => k.endsWith('.background')).map((k) => k.split('.')[0]));
    for (const part of parts) {
      for (const th of themeIds(T)) {
        const bg = val(merged[`${part}.background`], th);
        const surface = val('{semantic.color.surface}', th);
        if (!bg || !surface || bg.toUpperCase() !== surface.toUpperCase()) continue;
        const border = val(merged[`${part}.border-color`], th);
        const borderWidth = merged[`${part}.border-width`] ? val(merged[`${part}.border-width`], th) : null;
        if (border && border.toUpperCase() !== surface.toUpperCase() && (borderWidth == null || Number(borderWidth) > 0)) continue;
        const shadows = val(merged[`${part}.elevation`], th);
        const shown = Array.isArray(shadows) && shadows.some((s) => s?.color && contrast(over(s.color, surface), surface) >= 1.1);
        if (shown) continue;
        out.push({ variant: vid, part, theme: th, why: `${part} is the page surface (${surface}) with no border${Array.isArray(shadows) && shadows.length ? ' and a shadow that does not show against it' : ' or shadow'}: a static ${vid} ${c.name.toLowerCase()} is invisible in the ${th} theme` });
      }
    }
  }
  return out;
}

export async function buildVisualReview(root, { render = true, platform = PLATFORM_DIR[process.platform] ?? 'linux', log = () => {} } = {}) {
  const cfg = JSON.parse(await readFile(join(root, 'brand.config.json'), 'utf8'));
  const spec = JSON.parse(await readFile(join(root, 'components/components.json'), 'utf8'));
  const ev = JSON.parse(await readFile(join(root, 'research/evidence.json'), 'utf8').catch(() => '{"candidates":[]}'));
  const T = await loadTokens(root);
  const redirects = await loadRedirects(root);
  const byId = Object.fromEntries((ev.candidates ?? []).map((c) => [c.id, c]));
  const pkg = cfg.packageName;
  const pkgDir = join(root, 'packages', pkg);
  const widgetsTests = join(pkgDir, 'test/src/widgets');
  if (render && (await exists(widgetsTests))) {
    log('rendering platform goldens (flutter test --update-goldens, platform mode)…');
    execFileSync('flutter', ['test', '--update-goldens', '--dart-define=CALLSIGN_PLATFORM_GOLDENS=true', 'test/src/widgets'], { cwd: pkgDir, stdio: 'pipe' });
  }
  const gdir = (kind) => join(widgetsTests, 'goldens', kind);
  const list = async (dir) => ((await exists(dir)) ? (await readdir(dir)).filter((f) => f.endsWith('.png')).sort() : []);
  const ci = await list(gdir('ci'));
  const plat = await list(gdir(platform));
  const rel = (p) => p.slice(root.length + 1);
  const uploads = new Set();
  const widgetSrc = await (async function walk(d) {
    if (!(await exists(d))) return '';
    let s = '';
    for (const e of await readdir(d, { withFileTypes: true })) s += e.isDirectory() ? await walk(join(d, e.name)) : e.name.endsWith('.dart') ? await readFile(join(d, e.name), 'utf8') : '';
    return s;
  })(join(pkgDir, 'lib/src/widgets'));

  const brandSnake = cfg.brands[0].id.replace(/-/g, '_');
  const themes = themeIds(T);
  const components = [];
  let order = 0;
  for (const [id, c] of Object.entries(spec.components ?? {})) {
    const cls = `${pascal(spec.brand)}${c.name}`;
    const prefix = `${brandSnake}_${id.replace(/-/g, '_')}_`;
    const names = [...new Set([...ci, ...plat].filter((f) => f.startsWith(prefix)))];
    const goldens = names.map((f) => {
      const kind = f.slice(prefix.length, -4);
      const platformPath = plat.includes(f) ? rel(join(gdir(platform), f)) : null;
      if (platformPath) uploads.add(platformPath);
      return { file: f, kind, theme: /^states_(\w+)$/.exec(kind)?.[1] ?? 'light', scale: /x([\d.]+)$/.exec(kind)?.[1] ?? '1.0', ci: ci.includes(f) ? rel(join(gdir('ci'), f)) : null, platform: platformPath, url: null };
    });
    const findings = [];
    const built = new RegExp(`\\bclass\\s+${cls}\\b`).test(widgetSrc);
    if (!built) findings.push(`${cls} is not built`);
    for (const th of themes) if (built && !ci.includes(`${prefix}states_${th}.png`)) findings.push(`no CI golden ${prefix}states_${th}.png`);
    if (built && c.sizes && Object.keys(c.sizes).length && !ci.some((f) => f.startsWith(`${prefix}sizes_x`))) findings.push(`has sizes but no ${prefix}sizes_x*.png golden`);
    if (built && !names.some((f) => /x2\.0\.png$/.test(f))) findings.push('no text-scale 2.0 golden');
    if (built && render && goldens.some((g) => g.ci && !g.platform)) findings.push(`platform render missing for ${goldens.filter((g) => g.ci && !g.platform).map((g) => g.file).join(', ')}`);
    for (const inv of invisibleContainers(c, T)) findings.push(inv.why);

    const cited = [...new Set([...(c.evidence ?? []), ...Object.values(c.variants ?? {}).flatMap((v) => v.evidence ?? [])])];
    const evidence = [];
    for (const eid of cited) {
      const e = byId[resolveId(eid, redirects)];
      if (!e || e.kind !== 'component') continue;
      const v = e.value;
      const crop = async (p) => (p && (await exists(join(root, p))) ? (uploads.add(p), p) : null);
      const variant = Object.entries(c.variants ?? {}).find(([, x]) => (x.evidence ?? []).includes(eid))?.[0] ?? null;
      evidence.push({
        id: eid, variant, text: v.text ?? '', where: (e.sources ?? []).map((s) => s.where).filter(Boolean).slice(0, 2),
        crops: [{ state: 'default', crop: await crop(v.default?.crop), url: null }, ...(await Promise.all(Object.entries(v.states ?? {}).map(async ([state, s]) => ({ state, how: s.how, crop: await crop(s.crop), url: null }))))].filter((x) => x.crop),
      });
    }
    components.push({ id, order: order++, className: cls, name: c.name, type: c.type, status: c.status, description: c.description, built, variants: Object.keys(c.variants ?? {}), states: c.states, rules: c.rules ?? [], goldens, evidence, findings, decision: 'pending', note: '' });
  }
  const brand = cfg.brands[0];
  const meta = {
    title: `${brand.name}: visual review`, brand: brand.name, platform, themes, createdAt: new Date().toISOString(),
    subtitle: 'Each built widget, rendered by its golden tests, next to what the research saw. Mark each one: it matches, it needs a fix (say what), or the difference is a gap to live with for now. Text in the renders is a placeholder font when the brand ships no font files; judge color, shape, spacing, borders, focus rings and dimming.',
  };
  return { meta, components, uploads: [...uploads].sort() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const root = resolve(a.includes('--root') ? a[a.indexOf('--root') + 1] : join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  const out = await buildVisualReview(root, { render: !a.includes('--no-render'), log: console.log });
  await mkdir(join(root, '.forge'), { recursive: true });
  await writeFile(join(root, '.forge/visual-review.json'), JSON.stringify(out, null, 2) + '\n');
  const flagged = out.components.filter((c) => c.findings.length);
  console.log(`visual review: ${out.components.length} component(s), ${out.uploads.length} image(s) to upload, ${flagged.length} with findings -> .forge/visual-review.json`);
  for (const c of flagged) for (const f of c.findings) console.log(`  ${c.id}: ${f}`);
}

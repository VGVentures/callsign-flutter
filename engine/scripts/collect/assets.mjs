// Inventory a folder or zip of official brand files (logos in many formats, fonts, templates, standards) and write
// partial evidence (source type "asset-package"). Pure Node: no browser, nothing to install.
// What it does:
//   - lists every file with its type, size and pixel size, and skips archive junk;
//   - groups one artwork across its formats (logo.svg, logo.png, logo-cmyk.eps are one artwork);
//   - reads the exact fill and stroke colors out of SVG files;
//   - reads the family name out of font files;
//   - guesses traits from file and folder names (ground, orientation, variant, colorway, color space, year, status);
//   - flags runs of same-size numbered images as exported document pages, which are not artwork;
//   - (brand-forge's family-wide packages, --brand "*", are refused: callsign-flutter v1 has one brand per config.)
// Every trait is a guess from a name, recorded under "guess": synthesis confirms it by looking at the file.
// Artwork and font files are copied, unchanged, to research/<brand>/assets-<n>/files/ so evidence paths stay inside
// the repo. A zip is unpacked to .forge-tmp/ first. Documents stay where they are and are listed in inventory.json.
//
// Usage: node scripts/collect/assets.mjs --brand <id> --path <folder|zip> [--n 0] [--map "<path prefix>=<brand id>" ...] [--root <repo>]
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';
import { imageSize } from '../lib/imagesize.mjs';
import { readZip } from '../lib/zip.mjs';
import { isHex, normHex } from '../lib/color.mjs';

const JUNK = /(^|\/)(__MACOSX|\.git|\.svn)(\/|$)|(^|\/)(\.[^/]*|Thumbs\.db|desktop\.ini)$/i;
const TYPES = {
  vector: ['svg', 'eps', 'ai', 'pdf'], raster: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'tif', 'tiff', 'psd'],
  font: ['otf', 'ttf', 'woff', 'woff2', 'ttc'], document: ['pptx', 'potx', 'docx', 'dotx', 'xlsx', 'xltx', 'key', 'pages', 'numbers', 'indd', 'idml', 'doc', 'ppt'],
  media: ['mp4', 'mov', 'm4v', 'webm', 'mp3', 'wav', 'aif', 'aiff', 'gif'],
};
const typeOf = (ext) => Object.entries(TYPES).find(([, list]) => list.includes(ext))?.[0] ?? 'other';
const PREFER = ['svg', 'png', 'pdf', 'eps', 'ai', 'webp', 'jpg', 'jpeg', 'tif', 'tiff', 'psd', 'gif'];
const MAX_COPY = 25 * 1024 * 1024; // artwork larger than this is listed, not copied
const MAX_ENTRY = 500 * 1024 * 1024;
const DOC_WORDS = /guide|guidelines|standards|manual|book|deck|template|presentation|playbook|toolkit/;
const IMAGE_WORDS = /photo|photography|imagery|texture|pattern|background|illustration|wallpaper|screenshot|mockup/;
// Tokens that name a format or an export, not the artwork: dropped when grouping one artwork across files.
const FORMAT_WORDS = new Set(['rgb', 'cmyk', 'pms', 'pantone', 'spot', 'print', 'web', 'digital', 'screen', 'hires', 'lowres', 'hi', 'lo', 'res', 'large', 'small', 'lg', 'sm', '1x', '2x', '3x', '4x', 'png', 'svg', 'eps', 'pdf', 'jpg', 'jpeg', 'ai', 'final', 'copy', 'export', 'transparent']);

const posix = (p) => p.split(sep).join('/');
const words = (s) => s.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

function walk(dir, base = dir) {
  return readdirSync(dir).sort().flatMap((n) => {
    const p = join(dir, n), rel = posix(p.slice(base.length + 1));
    if (JUNK.test(rel)) return [];
    return statSync(p).isDirectory() ? walk(p, base) : [{ abs: p, rel }];
  });
}

/** Unpack a zip into dir. Entry names are checked so nothing lands outside it. Returns the names it skipped. */
function unzip(file, dir) {
  const skipped = [];
  for (const [name, e] of readZip(readFileSync(file))) {
    if (name.endsWith('/') || JUNK.test(name)) continue;
    const clean = normalize(name);
    if (isAbsolute(clean) || clean.split(sep).includes('..') || /^[a-z]:/i.test(clean)) { skipped.push(`${name} (path leaves the archive)`); continue; }
    if (e.size > MAX_ENTRY) { skipped.push(`${name} (larger than ${MAX_ENTRY / 1048576} MB)`); continue; }
    const out = join(dir, clean);
    mkdirSync(dirname(out), { recursive: true });
    try { writeFileSync(out, e.read()); } catch (err) { skipped.push(`${name} (${err.message})`); }
  }
  return skipped;
}

/** Traits guessed from the words of a path. Only what a word says outright; nothing is inferred from the artwork. */
export function guessTraits(rel) {
  const w = words(rel.replace(/\.[^.]+$/, '')), has = (...list) => list.some((x) => w.includes(x)), text = ' ' + w.join(' ') + ' ';
  const g = {};
  if (/ (on|for) dark | dark (bg|background|ground) /.test(text) || has('white', 'reverse', 'reversed', 'inverse', 'inverted', 'knockout', 'ko', 'negative')) g.on = 'dark';
  else if (/ (on|for) light | light (bg|background|ground) /.test(text) || has('black', 'positive')) g.on = 'light';
  if (has('horizontal', 'landscape', 'wide', 'inline')) g.orientation = 'horizontal';
  else if (has('vertical', 'stacked', 'portrait', 'centered', 'centred')) g.orientation = 'stacked';
  if (has('icon', 'mark', 'symbol', 'badge', 'monogram', 'favicon', 'avatar', 'emblem', 'glyph')) g.variant = 'mark';
  else if (has('wordmark', 'logotype')) g.variant = 'wordmark';
  else if (has('lockup')) g.variant = 'lockup';
  else if (has('secondary', 'alternate', 'alt')) g.variant = 'secondary';
  else if (has('primary', 'main', 'master')) g.variant = 'primary';
  if (has('white')) g.colorway = 'white';
  else if (has('black')) g.colorway = 'black';
  else if (has('mono', 'monochrome', '1c', 'single') || / one colou?r /.test(text)) g.colorway = 'mono';
  else if (has('gray', 'grey', 'grayscale', 'greyscale')) g.colorway = 'gray';
  else if (has('fullcolor', 'fullcolour', '4c') || / full colou?r /.test(text) || has('color', 'colour')) g.colorway = 'color';
  if (has('cmyk')) g.colorSpace = 'cmyk';
  else if (has('pms', 'pantone', 'spot')) g.colorSpace = 'spot';
  else if (has('rgb')) g.colorSpace = 'rgb';
  const year = w.find((x) => /^(19|20)\d\d$/.test(x));
  if (year) g.year = Number(year);
  if (has('old', 'legacy', 'deprecated', 'archive', 'archived', 'previous', 'retired', 'obsolete', 'donotuse')) g.status = 'deprecated';
  return g;
}

/** Fill, stroke and gradient-stop colors written in an SVG, as uppercase hex. */
export function svgColors(svg) {
  const out = new Set();
  const add = (raw) => {
    const v = String(raw).trim().toLowerCase();
    if (!v || /^(none|currentcolor|inherit|transparent|url\()/.test(v)) return;
    if (isHex(v)) return out.add(normHex(v).slice(0, 7));
    const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(v);
    if (m) return out.add('#' + m.slice(1, 4).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('').toUpperCase());
    if (v === 'black') return out.add('#000000');
    if (v === 'white') return out.add('#FFFFFF');
  };
  for (const m of svg.matchAll(/\b(?:fill|stroke|stop-color|flood-color)\s*=\s*["']([^"']+)["']/gi)) add(m[1]);
  for (const m of svg.matchAll(/\b(?:fill|stroke|stop-color|flood-color)\s*:\s*([^;"'}]+)/gi)) add(m[1]);
  return [...out];
}

/**
 * What a TrueType, OpenType or WOFF file says about itself: { family (typographic family first), weight, italic,
 * variable }. null when the file can't be read (WOFF2 and collections are compressed or bundled: use the file name).
 */
export function fontInfo(buf) {
  try {
    const tables = new Map();
    const tag = buf.toString('latin1', 0, 4);
    if (tag === 'wOFF') {
      const n = buf.readUInt16BE(12);
      for (let i = 0; i < n; i++) { const p = 44 + i * 20; tables.set(buf.toString('latin1', p, p + 4), { off: buf.readUInt32BE(p + 4), comp: buf.readUInt32BE(p + 8), len: buf.readUInt32BE(p + 12) }); }
    } else if (tag === 'wOF2' || tag === 'ttcf') return null;
    else {
      const n = buf.readUInt16BE(4);
      for (let i = 0; i < n; i++) { const p = 12 + i * 16; tables.set(buf.toString('latin1', p, p + 4), { off: buf.readUInt32BE(p + 8), len: buf.readUInt32BE(p + 12) }); }
    }
    const table = (name) => { const t = tables.get(name); if (!t) return null; const raw = buf.subarray(t.off, t.off + (t.comp ?? t.len)); return t.comp && t.comp < t.len ? inflateSync(raw) : raw; };
    const name = table('name');
    if (!name) return null;
    const count = name.readUInt16BE(2), strings = name.readUInt16BE(4);
    const found = {};
    for (let i = 0; i < count; i++) {
      const p = 6 + i * 12, platform = name.readUInt16BE(p), id = name.readUInt16BE(p + 6), len = name.readUInt16BE(p + 8), off = name.readUInt16BE(p + 10);
      if (id !== 1 && id !== 16) continue;
      const raw = name.subarray(strings + off, strings + off + len);
      const s = platform === 1 ? raw.toString('latin1') : Buffer.from(raw).swap16().toString('utf16le');
      if (s.trim() && (!found[id] || platform === 3)) found[id] = s.trim();
    }
    const family = found[16] ?? found[1] ?? null;
    if (!family) return null;
    const os2 = table('OS/2');
    return { family, weight: os2 && os2.length >= 6 ? os2.readUInt16BE(4) || 400 : 400, italic: !!(os2 && os2.length >= 64 && (os2.readUInt16BE(62) & 1)), variable: tables.has('fvar') };
  } catch { return null; }
}
/** Family name alone (see fontInfo). */
export const fontFamily = (buf) => fontInfo(buf)?.family ?? null;
const STYLE_WORDS = new Set(['thin', 'hairline', 'extralight', 'ultralight', 'light', 'regular', 'normal', 'book', 'roman', 'medium', 'semibold', 'demibold', 'demi', 'semi', 'bold', 'extrabold', 'ultrabold', 'extra', 'ultra', 'black', 'heavy', 'italic', 'oblique', 'it', 'variable', 'vf', 'var', 'wght', 'wdth', 'ital', 'web', 'subset', 'latin']);
const WEIGHT_WORDS = { thin: 100, hairline: 100, extralight: 200, ultralight: 200, light: 300, regular: 400, normal: 400, book: 400, roman: 400, medium: 500, semibold: 600, demibold: 600, bold: 700, extrabold: 800, ultrabold: 800, black: 900, heavy: 900 };
/** Weight, style and variable-ness guessed from a font file's name, for files that can't be read. */
function fontTraitsFromName(file) {
  const w = words(basename(file, extname(file))).join('');
  const hit = Object.keys(WEIGHT_WORDS).sort((a, b) => b.length - a.length).find((k) => w.includes(k));
  return { weight: Number(w.match(/[1-9]00/)?.[0]) || (hit ? WEIGHT_WORDS[hit] : 400), italic: /italic|oblique/.test(w), variable: /variable|wght/.test(w) || /(^|[^a-z])vf([^a-z]|$)/i.test(basename(file)) };
}
const familyFromName = (file) => words(basename(file, extname(file))).filter((x) => !STYLE_WORDS.has(x) && !/^\d+$/.test(x)).map((x) => x[0].toUpperCase() + x.slice(1)).join(' ');

/**
 * Inventory one package and write research/<brand>/assets-<n>/{inventory.json,candidates.json}.
 * map: [[pathPrefix, brandId]] to assign folders by hand. Returns { source, counts, dir }.
 */
export function collectAssets({ root, brand, path, n = 0, map = [], log = console.log }) {
  const cfg = JSON.parse(readFileSync(join(root, 'brand.config.json'), 'utf8'));
  const ids = cfg.brands.map((b) => b.id);
  if (brand === '*') throw new Error('family-wide packages (--brand "*") are not supported: callsign-flutter generates one brand per config');
  if (!ids.includes(brand)) throw new Error(`"${brand}" is not a brand id in brand.config.json`);
  for (const [, id] of map) if (!ids.includes(id)) throw new Error(`--map: "${id}" is not a brand id`);
  const dir = join(root, 'research', brand, `assets-${n}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const source = { id: `${brand}:assets:${n}`, type: 'asset-package', brand, ref: path, status: 'ok' };
  const finish = (inventory, candidates) => {
    writeFileSync(join(dir, 'inventory.json'), JSON.stringify({ $generated: 'scripts/collect/assets.mjs', source, ...inventory }, null, 2) + '\n');
    writeFileSync(join(dir, 'candidates.json'), JSON.stringify({ source, candidates }, null, 2) + '\n');
    return { source, dir, counts: inventory.counts ?? {}, inventory };
  };
  const fail = (reason) => { Object.assign(source, { status: 'failed', reason }); return finish({}, []); };

  const given = resolve(root, path);
  if (!existsSync(given)) return fail(`not found: ${path}`);
  let base = given;
  const notes = [];
  if (statSync(given).isFile()) {
    if (!/\.zip$/i.test(given)) return fail('expected a folder or a .zip file');
    base = join(root, '.forge-tmp', `assets-${brand}-${n}`);
    rmSync(base, { recursive: true, force: true });
    mkdirSync(base, { recursive: true });
    try { notes.push(...unzip(given, base).map((s) => `not unpacked: ${s}`)); }
    catch (e) { return fail(`could not read the zip (${e.message}); unpack it and point at the folder`); }
  }
  const files = walk(base);
  if (!files.length) return fail('the package is empty');

  // --map can still assign a folder to the brand by hand (the only brand in v1); everything else is the brand's.
  const brandOf = (rel) => map.filter(([prefix]) => rel === prefix || rel.startsWith(prefix.replace(/\/?$/, '/'))).sort((a, b) => b[0].length - a[0].length)[0]?.[1] ?? brand;

  const rows = files.map(({ abs, rel }) => {
    const ext = extname(rel).slice(1).toLowerCase(), size = statSync(abs).size;
    let type = typeOf(ext);
    const low = rel.toLowerCase();
    if (ext === 'pdf' && (size > 4 * 1024 * 1024 || DOC_WORDS.test(low))) type = 'document';
    const row = { rel, abs, ext, type, bytes: size, brand: brandOf(rel) };
    if (type === 'vector' || type === 'raster') {
      row.kind = IMAGE_WORDS.test(low) ? 'image' : 'logo';
      if (['svg', 'png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext) && size < 64 * 1024 * 1024) {
        const buf = readFileSync(abs);
        try { const d = imageSize(buf); if (d?.width && d?.height) { row.w = d.width; row.h = d.height; } } catch { /* unreadable header */ }
        if (ext === 'svg') row.colors = svgColors(buf.toString('utf8'));
      }
    }
    if (type === 'font') {
      const info = ['otf', 'ttf', 'woff'].includes(ext) ? fontInfo(readFileSync(abs)) : null;
      Object.assign(row, fontTraitsFromName(rel), info ?? {}, { family: info?.family ?? familyFromName(rel), named: !info });
    }
    return row;
  });

  // Exported pages: four or more same-size rasters in one folder whose names differ only by a number.
  const runs = new Map();
  for (const r of rows.filter((x) => x.type === 'raster' && x.w && /\d/.test(basename(x.rel)))) {
    const k = `${dirname(r.rel)}|${r.w}x${r.h}|${basename(r.rel).replace(/\d+/g, '#')}`;
    runs.set(k, [...(runs.get(k) ?? []), r]);
  }
  for (const list of runs.values()) if (list.length >= 4) for (const r of list) { r.type = 'page'; delete r.kind; }

  // One artwork across formats: same brand, same name once format words and the extension are dropped.
  const groups = new Map();
  for (const r of rows.filter((x) => x.kind)) {
    const stem = words(basename(r.rel, extname(r.rel))).filter((x) => !FORMAT_WORDS.has(x)).join('-') || squash(basename(r.rel));
    const k = `${r.brand ?? ''}|${r.kind}|${stem}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const rank = (r) => { const i = PREFER.indexOf(r.ext); return i < 0 ? PREFER.length : i; };
  const artworks = [...groups.entries()].map(([k, list]) => {
    list.sort((a, b) => rank(a) - rank(b) || a.rel.localeCompare(b.rel));
    const guess = Object.assign({}, ...[...list].reverse().map((r) => guessTraits(r.rel)));
    delete guess.colorSpace; // a property of one file, not of the artwork
    const sized = list.find((r) => r.w);
    return {
      id: k.split('|').slice(2).join('|'), brand: list[0].brand, kind: list[0].kind,
      file: list[0].rel, formats: [...new Set(list.map((r) => r.ext))], vector: list.some((r) => r.type === 'vector'),
      ...(sized ? { w: sized.w, h: sized.h } : {}),
      colors: [...new Set(list.flatMap((r) => r.colors ?? []))],
      guess,
      files: list.map((r) => ({ rel: r.rel, bytes: r.bytes, ...(r.w ? { w: r.w, h: r.h } : {}), ...(guessTraits(r.rel).colorSpace ? { colorSpace: guessTraits(r.rel).colorSpace } : {}) })),
    };
  }).sort((a, b) => String(a.brand).localeCompare(String(b.brand)) || a.id.localeCompare(b.id));

  // Copy artwork into the repo, unchanged, so evidence can point at it.
  const repoPath = (rel) => posix(join('research', brand, `assets-${n}`, 'files', rel));
  for (const a of artworks) for (const f of a.files) {
    if (f.bytes > MAX_COPY) { f.copied = false; continue; }
    const out = join(dir, 'files', f.rel);
    mkdirSync(dirname(out), { recursive: true });
    cpSync(join(base, f.rel), out);
    f.copied = true;
  }

  const fonts = [...rows.filter((r) => r.type === 'font').reduce((m, r) => {
    const k = `${r.brand ?? ''}|${r.family}`;
    const e = m.get(k) ?? { family: r.family, brand: r.brand, files: [] };
    // Supplied font files are copied in beside the artwork, unchanged, so the brand's own type can be used
    // (synthesis lists them in brand.config.json fonts[].files; the scaffold bundles them). Weight and style come from the file, or from its name when it can't be read.
    const copied = r.bytes <= MAX_COPY;
    if (copied) { const out = join(dir, 'files', r.rel); mkdirSync(dirname(out), { recursive: true }); cpSync(r.abs, out); }
    e.files.push({ rel: r.rel, weight: r.weight, italic: r.italic, variable: r.variable, ...(r.named ? { guessedFromName: true } : {}), copied });
    return m.set(k, e);
  }, new Map()).values()];
  const list = (type) => rows.filter((r) => r.type === type).map((r) => ({ rel: r.rel, brand: r.brand, bytes: r.bytes, ...(r.w ? { w: r.w, h: r.h } : {}) }));
  const unassigned = artworks.filter((a) => !a.brand).length + fonts.filter((f) => !f.brand).length;
  const counts = { files: rows.length, artworks: artworks.length, logos: artworks.filter((a) => a.kind === 'logo').length, fonts: fonts.length, documents: list('document').length, pages: list('page').length, unassigned };

  // Candidates: artwork that could be copied in, the colors written in its vectors, and the font families supplied.
  const candidates = [];
  const where = (rel) => ({ source: source.id, where: rel });
  const role = (a) => [a.kind === 'logo' ? 'official file' : 'official image', a.guess.variant, a.guess.orientation, a.guess.on && `on ${a.guess.on}`, a.guess.colorway, a.guess.year, a.guess.status, a.vector ? 'vector' : 'raster only', '(traits guessed from the file name)'].filter(Boolean).join(', ');
  for (const a of artworks.filter((x) => x.brand && x.files[0].copied)) {
    candidates.push({ kind: a.kind, value: repoPath(a.file), brand: a.brand, role: role(a), count: 1, sourceType: 'asset-package', sources: a.files.slice(0, 4).map((f) => where(f.rel)) });
  }
  const colors = new Map();
  for (const a of artworks.filter((x) => x.brand && x.kind === 'logo' && x.guess.status !== 'deprecated')) for (const c of a.colors) {
    const k = `${a.brand}|${c}`, e = colors.get(k) ?? { brand: a.brand, value: c, files: [] };
    e.files.push(a.file);
    colors.set(k, e);
  }
  for (const c of colors.values()) candidates.push({ kind: 'color', value: c.value, brand: c.brand, role: 'logo fill', count: c.files.length, sourceType: 'asset-package', sources: c.files.slice(0, 3).map(where) });
  for (const f of fonts) candidates.push({ kind: 'font-family', value: f.family, brand: f.brand ?? '*', role: 'font file supplied', count: f.files.length, sourceType: 'asset-package', sources: f.files.slice(0, 3).map((x) => where(x.rel)) });

  if (unassigned) notes.push(`${unassigned} artwork or font group(s) could not be matched to a brand by path: assign their folders with --map "<path prefix>=<brand id>" and run again`);
  const big = artworks.flatMap((a) => a.files.filter((f) => f.copied === false).map((f) => f.rel));
  if (big.length) notes.push(`${big.length} file(s) over ${MAX_COPY / 1048576} MB were listed but not copied: ${big.slice(0, 5).join(', ')}`);
  if (list('document').length) notes.push(`${list('document').length} document(s) are in the package: collect each one as a brand document (references/docs.md)`);
  if (!artworks.length && !fonts.length) Object.assign(source, { status: 'failed', reason: 'no artwork or font files found in the package' });
  else if (unassigned || notes.some((x) => x.startsWith('not unpacked'))) Object.assign(source, { status: 'partial', reason: notes.filter((x) => /could not be matched|not unpacked/.test(x)).join('; ').slice(0, 400) });
  const res = finish({ counts, notes, artworks, fonts, documents: list('document'), pages: list('page'), media: list('media'), other: list('other') }, candidates);
  log(`assets: ${source.id} ${source.status}: ${counts.files} files, ${counts.logos} logo artwork(s) in ${[...new Set(artworks.map((a) => a.brand).filter(Boolean))].length} brand(s), ${counts.fonts} font famil${counts.fonts === 1 ? 'y' : 'ies'}, ${counts.documents} document(s)${counts.pages ? `, ${counts.pages} exported page(s)` : ''}`);
  for (const x of notes) log(`  ${x}`);
  return res;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const arg = (k) => (a.includes(k) ? a[a.indexOf(k) + 1] : undefined);
  const root = resolve(arg('--root') ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  const map = a.flatMap((x, i) => (x === '--map' && a[i + 1]?.includes('=') ? [[a[i + 1].slice(0, a[i + 1].lastIndexOf('=')).replace(/^\/+|\/+$/g, ''), a[i + 1].slice(a[i + 1].lastIndexOf('=') + 1)]] : []));
  if (!arg('--brand') || !arg('--path')) { console.error('Usage: node scripts/collect/assets.mjs --brand <id> --path <folder|zip> [--n 0] [--map "<path prefix>=<brand id>"]'); process.exit(2); }
  try {
    const r = collectAssets({ root, brand: arg('--brand'), path: arg('--path'), n: Number(arg('--n') ?? 0), map });
    if (r.source.status === 'failed') { console.error(`assets: ${r.source.id} failed: ${r.source.reason}`); process.exit(1); }
  } catch (e) { console.error(`assets: ${e.message}`); process.exit(1); }
}

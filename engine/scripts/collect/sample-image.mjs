// Sample dominant colors from images (screenshots, app-store shots, logo rasters, PDF page renders) using the
// browser's canvas, so no Python or native image libraries are needed. Writes partial evidence (sourceType "vision").
// Each image yields up to K colors with their share of non-background pixels; near-white/near-black backgrounds and
// anti-aliasing noise are filtered.
//
// Usage: node scripts/collect/sample-image.mjs --brand <id> --source <id> --out <dir> <image|dir> [...] [--k 8] [--role screen|logo]
import { readdir, readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join, extname, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadPlaywright } from './web.mjs';

const IMG = /\.(png|jpe?g|webp|gif|svg|avif)$/i;
async function expand(paths) {
  const out = [];
  for (const p of paths) {
    const s = await stat(p);
    if (s.isDirectory()) for (const f of (await readdir(p)).sort()) { if (IMG.test(f)) out.push(join(p, f)); }
    else if (IMG.test(p)) out.push(p);
  }
  return out;
}

// Runs in the page: quantize to 5 bits per channel, count, merge near neighbours, return top K.
function sampleInPage({ dataUrl, k, maxSide }) {
  return new Promise((done) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round((img.naturalWidth || 300) * scale)), h = Math.max(1, Math.round((img.naturalHeight || 150) * scale));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data;
      const bins = new Map(); let total = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 200) continue;
        const key = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
        const b = bins.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
        b.n++; b.r += d[i]; b.g += d[i + 1]; b.b += d[i + 2]; bins.set(key, b); total++;
      }
      let list = [...bins.values()].map((b) => ({ r: b.r / b.n, g: b.g / b.n, b: b.b / b.n, n: b.n })).sort((a, b) => b.n - a.n);
      const merged = [];
      for (const x of list) {
        const m = merged.find((y) => Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b) < 24);
        if (m) { const n = m.n + x.n; m.r = (m.r * m.n + x.r * x.n) / n; m.g = (m.g * m.n + x.g * x.n) / n; m.b = (m.b * m.n + x.b * x.n) / n; m.n = n; }
        else merged.push({ ...x });
        if (merged.length > 64) break;
      }
      const hex = (v) => Math.round(v).toString(16).padStart(2, '0');
      done({ w: img.naturalWidth, h: img.naturalHeight, total, colors: merged.sort((a, b) => b.n - a.n).slice(0, k).map((m) => ({ hex: ('#' + hex(m.r) + hex(m.g) + hex(m.b)).toUpperCase(), share: Math.round((m.n / total) * 1000) / 1000 })) });
    };
    img.onerror = () => done({ error: 'decode failed' });
    img.src = dataUrl;
  });
}

export async function sampleImages({ brand, source, files, k = 8, role = 'screen', root }) {
  const chromium = await loadPlaywright();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<html><body></body></html>');
  const results = [];
  for (const f of files) {
    const ext = extname(f).slice(1).toLowerCase().replace('jpg', 'jpeg').replace('svg', 'svg+xml');
    const dataUrl = `data:image/${ext};base64,${(await readFile(f)).toString('base64')}`;
    const r = await page.evaluate(sampleInPage, { dataUrl, k, maxSide: 600 });
    results.push({ file: root ? relative(root, f) : f, ...r });
  }
  await browser.close();
  const candidates = [];
  for (const r of results) for (const c of r.colors ?? []) {
    if (c.share < 0.01) continue;
    candidates.push({ kind: 'color', value: c.hex, brand, role: `${role} pixels ${(c.share * 100).toFixed(1)}%`, count: Math.max(1, Math.round(c.share * 100)), sources: [{ source, where: r.file, screenshot: r.file }], sourceType: 'vision' });
  }
  return { results, candidates };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const val = (f, d) => (a.includes(f) ? a[a.indexOf(f) + 1] : d);
  const flags = new Set(['--brand', '--source', '--out', '--k', '--role', '--root']);
  const inputs = a.filter((x, i) => !x.startsWith('--') && !flags.has(a[i - 1]));
  const brand = val('--brand'), source = val('--source'), out = val('--out');
  if (!brand || !source || !out || !inputs.length) { console.error('Usage: sample-image.mjs --brand <id> --source <id> --out <dir> <image|dir>... [--k 8] [--role screen|logo]'); process.exit(2); }
  const files = await expand(inputs.map((p) => resolve(p)));
  const { results, candidates } = await sampleImages({ brand, source, files, k: Number(val('--k', 8)), role: val('--role', 'screen'), root: val('--root') ? resolve(val('--root')) : undefined });
  await mkdir(out, { recursive: true });
  await writeFile(join(out, 'samples.json'), JSON.stringify(results, null, 2));
  await writeFile(join(out, 'candidates.json'), JSON.stringify({ source: { id: source, type: 'vision', brand, status: results.length ? 'ok' : 'failed' }, candidates }, null, 2));
  console.log(`sampled ${results.length} image(s), ${candidates.length} color candidates -> ${out}`);
}

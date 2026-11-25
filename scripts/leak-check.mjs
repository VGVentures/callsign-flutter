// Leak guard: callsign-flutter must stay brand-agnostic.
// Fails when any repo file (tracked or untracked, minus .gitignore'd) contains:
//   1. a term from the git-ignored .leak-terms file (one per line, case-insensitive; lines starting with "# " are comments), or
//      from the CALLSIGN_FLUTTER_LEAK_TERMS env var (comma-separated). Put real client names, domains and
//      signature hex values there so the list itself never enters the repo.
//   2. a hex color literal outside the allowed paths (fixtures and test data), other than black/white.
//   3. a well-known font family name outside the allowed paths.
//   Dart color literals (0xAARRGGBB) count as hex.
// Usage: node scripts/leak-check.mjs [--quiet]
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.LEAK_CHECK_ROOT ?? join(dirname(fileURLToPath(import.meta.url)), '..');  // LEAK_CHECK_ROOT: used by the leak-check test
const cfg = JSON.parse(await readFile(join(ROOT, 'leak-check.config.json'), 'utf8'));
const quiet = process.argv.includes('--quiet');

const terms = [
  ...(await readFile(join(ROOT, '.leak-terms'), 'utf8').catch(() => '')).split('\n'),
  ...(process.env.CALLSIGN_FLUTTER_LEAK_TERMS ?? '').split(','),
].map((t) => t.trim().toLowerCase()).filter((t) => t && !t.startsWith('# ') && t !== '#');
if (!terms.length && !quiet) console.warn('leak-check: no .leak-terms file and no CALLSIGN_FLUTTER_LEAK_TERMS; only generic checks run.');

const glob = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '\u0001').replace(/\*\*/g, '\u0002').replace(/\*/g, '[^/]*').replace(/\u0001/g, '(?:.*/)?').replace(/\u0002/g, '.*') + '$');
const allowed = (rel, list) => list.some((g) => glob(g).test(rel));
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const TEXT = /\.(mjs|cjs|js|ts|astro|json|md|css|html|svg|yml|yaml|py|txt|toml|dart|arb)$/i;

const hexRe = /(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
const dartColorRe = /\b0[xX][0-9a-fA-F]{8}\b/g; // Color(0xFFRRGGBB) and friends
const okHex = new Set(cfg.allowedHex.map((h) => h.toLowerCase()));
const fontRe = new RegExp(`\\b(${cfg.fonts.map((f) => f.replace(/ /g, '\\s+')).join('|')})\\b`, 'gi');

const findings = [];
for (const rel of files) {
  if (!TEXT.test(rel) || allowed(rel, cfg.skip)) continue;
  const text = await readFile(join(ROOT, rel), 'utf8').catch(() => null);
  if (text == null) continue;
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    const at = `${rel}:${i + 1}`;
    const low = line.toLowerCase();
    for (const t of terms) if (low.includes(t)) findings.push(`${at}  leak term "${t}"`);
    if (!allowed(rel, cfg.hexAllowedIn)) {
      for (const m of line.matchAll(hexRe)) if (!okHex.has(m[0].toLowerCase())) findings.push(`${at}  hex literal ${m[0]}`);
      for (const m of line.matchAll(dartColorRe)) if (!okHex.has(m[0].toLowerCase())) findings.push(`${at}  Dart color literal ${m[0]}`);
    }
    // A name right after a dot is a member (BorderRadius.circular), not a font family.
    if (!allowed(rel, cfg.fontAllowedIn)) for (const m of line.matchAll(fontRe)) if (line[m.index - 1] !== '.') findings.push(`${at}  font name "${m[0]}"`);
  });
}

if (findings.length) {
  console.log(`leak-check: ${findings.length} finding(s)`);
  for (const f of findings) console.log('  ' + f);
  process.exit(1);
}
if (!quiet) console.log(`leak-check: clean (${files.length} files, ${terms.length} private terms)`);

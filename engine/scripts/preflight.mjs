// Check what this machine can do before a callsign-flutter run.
// Required: node >= 20, git, flutter, dart (the generated repo is a Flutter workspace that must analyze and test).
// Optional (coverage only): very_good_cli (CI workflow templates), gh (publish), Playwright + Chromium (web crawl,
// component crops and forced states, image sampling). Exit 1 only when something required is missing.
// Usage: node scripts/preflight.mjs [--json]
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const has = (cmd, args = ['--version']) => {
  try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 }).trim().split('\n')[0]; } catch { return null; }
};

export async function preflight() {
  const major = Number(process.versions.node.split('.')[0]);
  const flutter = has('flutter', ['--version']);
  const dart = has('dart', ['--version']);
  const vgv = has('very_good', ['--version']);
  const git = has('git');
  const gh = has('gh');
  const checks = [
    { id: 'node', required: true, ok: major >= 20, detail: `v${process.versions.node}`, fix: 'Install Node 20+ (https://nodejs.org or `brew install node`).' },
    { id: 'git', required: true, ok: !!git, detail: git ?? 'missing', fix: 'Install git.' },
    { id: 'flutter', required: true, ok: !!flutter, detail: flutter ?? 'missing', fix: 'Install the Flutter SDK (https://docs.flutter.dev/get-started/install) and put it on PATH.' },
    { id: 'dart', required: true, ok: !!dart, detail: dart ?? 'missing', fix: 'Dart ships with Flutter: put `flutter/bin` on PATH.' },
    { id: 'very_good', required: false, ok: !!vgv, detail: vgv ?? 'missing', fix: 'Run `dart pub global activate very_good_cli` (CI workflow and lint conventions).' },
    { id: 'gh', required: false, ok: !!gh, detail: gh ?? 'missing', fix: 'Install the GitHub CLI and run `gh auth login` to publish repos.' },
  ];
  let pw = null;
  try { const { chromium } = await import('playwright'); const b = await chromium.launch(); await b.close(); pw = 'ok'; }
  catch (e) { pw = /Executable doesn't exist|install/i.test(String(e)) ? 'browser missing' : 'not installed'; }
  checks.push({ id: 'playwright', required: false, ok: pw === 'ok', detail: pw, fix: 'Run `npm install` then `npx playwright install chromium` (web crawl, component crops and states, image sampling).' });
  return checks;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const checks = await preflight();
  if (process.argv.includes('--json')) console.log(JSON.stringify(checks));
  else for (const c of checks) console.log(`${c.ok ? 'ok  ' : c.required ? 'FAIL' : 'warn'} ${c.id.padEnd(10)} ${c.detail ?? ''}${c.ok ? '' : `\n     ${c.fix}`}`);
  process.exit(checks.some((c) => c.required && !c.ok) ? 1 : 0);
}

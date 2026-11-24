// D02: generated packages build on package:flutter/widgets.dart only. Fails when any packages/*/lib Dart file imports
// or exports Material or Cupertino (the SDK libraries or the material_ui / cupertino_ui packages), or when a package
// pubspec depends on those packages or sets uses-material-design. Apps (the Widgetbook catalog) are not checked.
// Usage: node scripts/checks/no-material.mjs [--root <repo>]   Exit 1 on any finding.
import { readFile, readdir, access } from 'node:fs/promises';
import { join, resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BANNED_IMPORT = /^\s*(?:import|export)\s+['"](package:(?:flutter\/(?:material|cupertino)\.dart|material_ui\/|cupertino_ui\/)[^'"]*)['"]/gm;
const BANNED_DEP = /^\s{2}(material_ui|cupertino_ui)\s*:/m;
const MATERIAL_FONTS = /^\s*uses-material-design\s*:\s*true/m;

const exists = (p) => access(p).then(() => true, () => false);
async function dartFiles(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await dartFiles(p)));
    else if (e.name.endsWith('.dart')) out.push(p);
  }
  return out;
}

export async function checkNoMaterial(root) {
  const findings = [];
  const pkgs = join(root, 'packages');
  if (!(await exists(pkgs))) return [`${relative(root, pkgs) || 'packages'}: missing`];
  for (const e of await readdir(pkgs, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const pkg = join(pkgs, e.name);
    const lib = join(pkg, 'lib');
    if (await exists(lib)) {
      for (const f of await dartFiles(lib)) {
        const src = await readFile(f, 'utf8');
        for (const m of src.matchAll(BANNED_IMPORT)) {
          const line = src.slice(0, m.index).split('\n').length;
          findings.push(`${relative(root, f)}:${line}: imports ${m[1]}`);
        }
      }
    }
    const pubspecPath = join(pkg, 'pubspec.yaml');
    if (await exists(pubspecPath)) {
      const pubspec = await readFile(pubspecPath, 'utf8');
      const deps = pubspec.split(/^dev_dependencies:/m)[0];
      const dep = deps.match(BANNED_DEP);
      if (dep) findings.push(`${relative(root, pubspecPath)}: depends on ${dep[1]}`);
      if (MATERIAL_FONTS.test(pubspec)) findings.push(`${relative(root, pubspecPath)}: sets uses-material-design`);
    }
  }
  return findings;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = process.argv.slice(2);
  const root = resolve(a.includes('--root') ? a[a.indexOf('--root') + 1] : join(dirname(fileURLToPath(import.meta.url)), '../..'));
  const findings = await checkNoMaterial(root);
  if (findings.length) {
    console.log(`FAIL no-material: ${findings.length} finding(s)`);
    findings.forEach((f) => console.log('  ' + f));
    process.exit(1);
  }
  console.log('ok   no-material: packages/*/lib uses the widgets layer only');
}

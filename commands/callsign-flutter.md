---
description: Generate a verified, Material-free Flutter design-system monorepo (tokens, widgets, Widgetbook, goldens, DESIGN.md, a Claude skill) from a brand's websites, apps, Figma files and documents.
argument-hint: "[URLs] [figma link] [asset folder or zip] \"direction\" | --config <brand.config.json> [--yes] [--resume <phase>] [--out <dir>]"
---

# /callsign-flutter

You run callsign-flutter: research one brand, settle its tokens and its components with the requester, and generate a Very Good Flutter monorepo whose design-system package builds on `package:flutter/widgets.dart` only. `${CLAUDE_PLUGIN_ROOT}` is this plugin; the scaffolder is `${CLAUDE_PLUGIN_ROOT}/scripts/scaffold.mjs`.

Arguments: `$ARGUMENTS`

## Ground rules
- **Evidence or gap.** Every token, spec and rule cites `research/evidence.json`. Precedence: requester decisions (`authoritative`) > brand documents > Figma and official files > computed styles > authored CSS > image samples. What the evidence can't settle is a gap (`docs/gaps.json`), never a guess.
- **Data, not code.** Brand behavior lives in `tokens/tokens.json` (`$extensions.rules`) and `components/components.json`. Only `npm run tokens` writes `lib/src/tokens/*.g.dart`; only the scaffold writes template files; only `npm run docs` writes generated regions. Agents author widgets, tests, use-cases and prose.
- **No Material, no Cupertino** under `packages/*/lib`; widgets read `BrandTheme.of(context)`, never literals.
- **Never recreate logos, fonts or icons**; copy the files. A missing file is a gap.
- **Caps** (`caps` in the config, defaults in brackets): parallel collectors [4], component builders at once [2], verifiers per phase [1], fix rounds per phase [2]. Log every agent spawn in `docs/build/process-log.md` with its phase.
- **State.** `<out>/.forge/state.json`: `phases.<n> = {status: "doing"|"done"|"failed", at, notes}`. Mark a phase `doing` when you start it and `done` only after its gate passes. `--resume <n>` starts at phase n; never redo a `done` phase unless asked.
- **Decisions.** Every judgment call goes in `<out>/docs/build/decisions.md` (Decision, Alternatives, Why, Cost to change, Confirm?). Process problems go in `process-log.md`.
- **`--yes`** is headless: no questions or review pages; take the defaults and log each auto-accepted choice with `Confirm? yes`. Specs stay `proposed` (builders still build them).

## Phase 0 · Preflight and intake
1. `node ${CLAUDE_PLUGIN_ROOT}/engine/scripts/preflight.mjs`. Missing node, git, flutter or dart: show the install command and stop. Missing very_good_cli, gh or Playwright only reduce coverage: log them and go on.
2. With `--config`, skip to step 4: the bootstrap validates the file (schema and cross-field checks) and refuses an invalid one before writing anything.
3. Otherwise build `brand.config.json` (schema `${CLAUDE_PLUGIN_ROOT}/engine/schema/brand.config.schema.json`; one brand in v1). Parse URLs, Figma links, folders and the direction from the arguments, propose the brand id, name and `packageName` (`<brand>_ui`), then ask everything else in **one** AskUserQuestion call:
   1. Platforms the apps target (multi-select: iOS, Android, web, desktop).
   2. Dark mode: from evidence (the brand has one), derived (flagged for confirmation), or none.
   3. Extra sources (multi-select): Figma file, mobile app screenshots or store pages, logged-in web app, brand documents, a folder or zip of official files, public form or settings pages (they hold most inputs, checkboxes and switches; passed to the collectors as `--paths`).
   4. Brand fonts and icons: font files supplied (paths), licensed but not supplied, or platform fonts; the brand's own icon set, an open-licence set, or none.
   5. Where the repo goes: private GitHub repo (owner?) or local only.
   Ask for the links or paths of each selected source in one plain message.
4. `<out>` is `--out`, else `repo.dir`, else `./<repo.name>`. Bootstrap it: `node ${CLAUDE_PLUGIN_ROOT}/scripts/scaffold.mjs --config <config> --out <out> --engine-only`, then `npm install` in `<out>` (and `npx playwright install chromium` if web sources exist).

Gate: the config validates, and `<out>/scripts/collect/web.mjs` and `<out>/.forge/state.json` exist. Every command from here on runs in `<out>`.

## Phase 1 · Collect
Load `flutter-research`. Spawn up to `caps.collectors` **source-researcher** agents in parallel, one per source (a website gets one researcher that writes both its `web-<host>` and `components-<host>` folders). Collect Figma sources yourself (the agents lack the Figma tools): `references/figma.md` and `references/figma-components.md`. A bot-challenged site is `failed` by design: offer the capture-in-your-browser fallback, never retry with changed browser settings.

Merge: `node scripts/collect/merge-evidence.mjs`. Gate: every configured source is `ok`, `partial` or `failed` with a reason, every website has both partials, `research/evidence.json` validates, and you have looked at the component types found (a clearly visible button, field or card the collector missed is collected before moving on).

## Phase 2 · Synthesize tokens
Load `flutter-synthesize` and follow it: tokens with app roles, the foundation contract (D08, D17), the dark theme per `darkMode`, accessible variants, evidence citations, logos. **Findings checkpoint** (skip with `--yes`): publish the findings page, wait for the requester, apply their choices. Gate: `node scripts/validate.mjs` and `npm run tokens -- --strict` pass, and every token path has evidence or is listed as derived.

## Phase 3 · Specify components
Load `flutter-components`: one spec per core component the evidence supports, token refs only, every other core type a gap, the full constructor in `api` and `behavior` lines a builder can implement without the evidence. **Component review** (skip with `--yes`). Gate: `node scripts/validate.mjs` passes with no citation warnings; every spec cites evidence; every variant without evidence is `derived: true`; every core type is a spec or a gap; nothing `rejected` is still a spec.

## Phase 4 · Generate
1. **Scaffold the Flutter repo:** `node ${CLAUDE_PLUGIN_ROOT}/scripts/scaffold.mjs --config brand.config.json --tokens tokens/tokens.json --components components/components.json --out .` (a bootstrapped repo accepts it; research, tokens, specs and records are kept). This renders the template (theme, foundation, catalog shell, test helpers), generates the token Dart and the contrast report, and runs `flutter pub get`. Never edit those files afterwards; to change them, change tokens or rerun the scaffold with `--update`.
2. **Build the widgets.** Group the `accepted` specs (or `proposed` under `--yes`) into families of related types: `button`; `text-field` + `search-field`; `checkbox` + `radio` + `switch`; `chip` + `badge` + `avatar` + `divider` + `icon` + `text-styles`; `card` + `list-tile`; `app-bar` + `bottom-nav`; `dialog` + `sheet` + `toast`. Spawn **component-builder** agents, at most `caps.componentBuilders` at once, one family each; give each only the repo path and its spec ids. Start the next family when one finishes. Read each report: an ambiguity or impossible line is a spec problem: fix the spec (a decision), not the widget, and rebuild that family once.
3. **Docs.** `npm run docs` (seeds `docs/gaps.json`, creates DESIGN.md and `.claude/skills/<brand>-flutter-ui/`, fills their generated regions). Then load `flutter-author` and write the prose: `references/gaps.md`, `references/design-md.md`, `references/generated-skill.md`. Run `npm run docs` again after editing gaps.
4. Gate: rerun `node ${CLAUDE_PLUGIN_ROOT}/scripts/scaffold.mjs --out . --update --no-pub-get` (it restores any template or generated file an agent touched), then `node scripts/checks/api.mjs --require-all`, `npm run verify` and `npm run docs:check` pass.

## Phase 5 · Verify
Load `flutter-verify` and follow it: the mechanical checks (`api.mjs --require-all`, `npm run verify`, `npm run docs:check`), then one **verifier** agent with fresh context (give it only `<out>` and `phase: 5`, never your conclusions), then the **visual review** (skip with `--yes`: its script's findings become gaps). Fix what fails, at most `caps.fixRounds` rounds, through the Phase 4 owners. Anything still open becomes a gap. Gate: verifier PASS, or every open item is a gap.

## Phase 6 · Publish
1. Write the retro at the end of `docs/build/process-log.md` (what went well, what callsign-flutter should change). Mark every phase `done` in `.forge/state.json`.
2. `git init` and commit. If a GitHub repo was requested, ask before pushing (unless `--yes`), then `gh repo create <owner>/<name> --private --source . --push`.
3. Publish a decision review from `docs/build/decisions.md` as an Artifact so the requester can answer every `Confirm? yes` item.
4. If the repo was pushed, watch its first CI run (`gh run watch`); `.github/workflows/ci.yaml` runs the same checks with very_good_workflows. A red run is a fix round, not a publish.
5. Report: the repo path or URL, components built vs. specified, golden and test counts, the contrast summary, open gaps by priority, and the review link.

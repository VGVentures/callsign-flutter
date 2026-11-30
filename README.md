# callsign-flutter

A Claude Code plugin that researches a brand (websites, apps, Figma, brand documents), settles its design tokens and components with the requester, and generates a Very Good Flutter monorepo: a Material-free design-system package, a Widgetbook catalog, golden tests, CI, DESIGN.md and a Claude skill for building UIs with it.

```
/callsign-flutter <url> [figma-url] [assets] "direction"
```

Status: under construction. See `PLAN.md` for the design and `docs/build/tasks.md` for milestone status.

## Install
The repo root is the plugin and `.claude-plugin/marketplace.json` lists it, so the repo is also its own marketplace. In any Claude Code session:
```
/plugin marketplace add VGVentures/callsign-flutter
/plugin install callsign-flutter@callsign-flutter
```
The repo is private: you need read access and git credentials (for example `gh auth login`). Pull new versions with `/plugin marketplace update callsign-flutter`.

From a local checkout, pass the checkout path to `/plugin marketplace add` instead, or try it for one session with `claude --plugin-dir <path-to-checkout>`.

To offer it to everyone working in a project, add this to that project's `.claude/settings.json`. Claude Code then asks teammates to install it when they trust the folder:
```json
{
  "extraKnownMarketplaces": {
    "callsign-flutter": { "source": { "source": "github", "repo": "VGVentures/callsign-flutter" } }
  },
  "enabledPlugins": { "callsign-flutter@callsign-flutter": true }
}
```

## Use
Open Claude Code in the folder where the generated repo should go:
```
/callsign-flutter https://brand.example [figma-url] [assets-folder-or-zip] "direction"
/callsign-flutter --config brand.config.json [--out <dir>] [--yes] [--resume <phase>]
```
`--yes` runs headless (no questions or review pages, defaults logged for confirmation); `--resume <n>` restarts at phase n. Phase 0 runs `engine/scripts/preflight.mjs` and stops if Node 20+, git, Flutter 3.47+ or `dart` is missing; very_good_cli, `gh` and Playwright Chromium are optional and only reduce coverage.

## Develop
```
npm run verify          # validate fixtures, leak-check, tests (scaffolds every fixture, then flutter analyze/test in each)
npm test -- --fast      # skip the Flutter steps
npm run scaffold -- --config <brand.config.json> --tokens <tokens.json> [--components <components.json>] --out <dir>   # generate a repo
```
Requires Node 20+ and Flutter 3.47+ (`dart` on the PATH), plus Playwright for the collector tests: `npm install && npx playwright install chromium`. `node engine/scripts/preflight.mjs` checks all of it.

- `engine/flutter/template/` holds the template-owned files of a generated repo (theme, foundation, their tests, the Widgetbook shell), with `{{package}}`, `{{brand}}`, `{{Brand}}`, `{{brandName}}` and `{{workspace}}` placeholders. `engine/flutter/seed/` holds files written once and then authored (widget barrel, Widgetbook component lists, package README).
- `engine/scripts/tokens/build.mjs` (`npm run tokens` in a generated repo) writes `lib/src/tokens/*.g.dart`, pubspec font and icon entries, and `tokens/contrast.json`.
- Each fixture is `fixtures/<brand>/{brand.config.json,tokens.json,components.json}`; fernhill also has `evidence.json` (component evidence from `test/challenge-site`, with the cited crops under `research/`). `fixtures/fernhill/expected/` is the hand-built reference output for the fictional Fernhill brand: scaffold output plus authored widgets, tests and use-cases. The scaffold test checks every template and generated file in it byte for byte. `fixtures/north-quay/` is a second fictional brand, shaped differently, with no reference repo.
- `engine/scripts/collect/` holds the collectors a generated repo runs in research (Phase 1): `web.mjs` (token evidence from a website), `components.mjs` (component variants with forced states and crops), `assets.mjs` (folders or zips of official files), `sample-image.mjs` (colors from images) and `merge-evidence.mjs` (all partials into `research/evidence.json`). `skills/flutter-research/` tells the agents how to run and check them, and `agents/source-researcher.md` runs one source.
- `engine/scripts/synthesize/` turns evidence into tokens with the requester (Phase 2): `summarize.mjs`, `findings.mjs` and `apply-findings.mjs` around the findings review page in `skills/flutter-synthesize/assets/`; `engine/scripts/tokens/a11y-variant.mjs` finds accessible variants of failing colors.
- `engine/scripts/components/` turns component evidence into `components/components.json` specs (Phase 3, schema `engine/schema/component.schema.json`, token refs only): `summarize.mjs` matches collected styles to tokens, `review.mjs` and `apply-review.mjs` run the component review page in `skills/flutter-components/assets/`.
- `test/challenge-site/` is a fictional web app built to trip the component collector; `test/challenge-site.expected.json` says what it must find. `fixtures/fernhill/site/` is the site the token collector is tested on, and `test/bot-wall-site/` a bot-challenge page the collectors must refuse.
- `skills/flutter-author/` and `agents/component-builder.md` build widgets, tests and use-cases from specs (Phase 4); `engine/scripts/docs/build.mjs` (`npm run docs`) writes the gaps backlog, DESIGN.md and the generated skill.
- `skills/flutter-verify/` and `agents/verifier.md` run Phase 5. `engine/scripts/checks/` holds the generated repo's checks: `no-material.mjs`, `drift.mjs` (generated token files untouched, no literals in widgets, no barrel import inside `lib/`) and `api.mjs` (each widget's constructor equals its spec's `api`; `--require-all` also wants tests, goldens and a use-case). `engine/scripts/review/visual.mjs` and `apply-visual.mjs` run the visual review page in `skills/flutter-verify/assets/`. The template's `catalog_a11y_test.dart` checks contrast and tap targets for every use-case, and `.github/workflows/ci.yaml` runs it all on GitHub with very_good_workflows.
- `evals/` holds the trigger and output evals: `claude plugin eval . --runs 1 --trust-plugin` (add `--scaffold` for `output-verify`, which seeds a repo with `scripts/eval-seed.mjs`).

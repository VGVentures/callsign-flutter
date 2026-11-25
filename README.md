# callsign-flutter

A Claude Code plugin that researches a brand (websites, apps, Figma, brand documents), settles its design tokens and components with the requester, and generates a Very Good Flutter monorepo: a Material-free design-system package, a Widgetbook catalog, golden tests, CI, DESIGN.md and a Claude skill for building UIs with it.

```
/callsign-flutter <url> [figma-url] [assets] "direction"
```

Status: under construction. See `PLAN.md` for the design and `docs/build/tasks.md` for milestone status.

## Develop
```
npm run verify          # validate fixtures, leak-check, tests (scaffolds every fixture, then flutter analyze/test in each)
npm test -- --fast      # skip the Flutter steps
npm run scaffold -- --config <brand.config.json> --tokens <tokens.json> --out <dir>   # generate a repo
```
Requires Node 20+ and Flutter 3.47+ (`dart` on the PATH). Later milestones also need Playwright.

- `engine/flutter/template/` holds the template-owned files of a generated repo (theme, foundation, their tests, the Widgetbook shell), with `{{package}}`, `{{brand}}`, `{{Brand}}`, `{{brandName}}` and `{{workspace}}` placeholders. `engine/flutter/seed/` holds files written once and then authored (widget barrel, Widgetbook component lists, package README).
- `engine/scripts/tokens/build.mjs` (`npm run tokens` in a generated repo) writes `lib/src/tokens/*.g.dart`, pubspec font and icon entries, and `tokens/contrast.json`.
- Each fixture is `fixtures/<brand>/{brand.config.json,tokens.json}`. `fixtures/fernhill/expected/` is the hand-built reference output for the fictional Fernhill brand: scaffold output plus authored widgets, tests and use-cases. The scaffold test checks every template and generated file in it byte for byte. `fixtures/north-quay/` is a second fictional brand, shaped differently, with no reference repo.

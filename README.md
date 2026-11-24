# callsign-flutter

A Claude Code plugin that researches a brand (websites, apps, Figma, brand documents), settles its design tokens and components with the requester, and generates a Very Good Flutter monorepo: a Material-free design-system package, a Widgetbook catalog, golden tests, CI, DESIGN.md and a Claude skill for building UIs with it.

```
/callsign-flutter <url> [figma-url] [assets] "direction"
```

Status: under construction. See `PLAN.md` for the design and `docs/build/tasks.md` for milestone status.

## Develop
```
npm run verify          # validate fixtures, leak-check, tests (incl. flutter analyze/test of the reference repo)
npm test -- --fast      # skip the Flutter steps
```
Requires Node 20+ and Flutter 3.47+. Later milestones also need `very_good_cli` and Playwright.

`fixtures/fernhill/expected/` is the hand-built reference output for the fictional Fernhill brand: a pub workspace with the Material-free `fernhill_ui` package and its Widgetbook catalog.

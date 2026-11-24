# callsign-flutter

A Claude Code plugin that researches a brand (websites, apps, Figma, brand documents), settles its design tokens and components with the requester, and generates a Very Good Flutter monorepo: a Material-free design-system package, a Widgetbook catalog, golden tests, CI, DESIGN.md and a Claude skill for building UIs with it.

```
/callsign-flutter <url> [figma-url] [assets] "direction"
```

Status: under construction. See `PLAN.md` for the design and `docs/build/tasks.md` for milestone status.

## Develop
```
npm run verify   # validate fixtures, leak-check, tests
```
Requires Node 20+. Later milestones also need Flutter, `very_good_cli` and Playwright.

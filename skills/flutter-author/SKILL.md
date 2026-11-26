---
name: flutter-author
description: Write the authored parts of a callsign-flutter repo - Material-free Dart widgets from components/components.json specs with their Widgetbook use-cases, widget, semantics and golden tests, then DESIGN.md prose, the gaps backlog and the generated Claude skill. Use in /callsign-flutter Phase 4 (component-builder agents load it per component family), or to rebuild a widget after its spec changes.
---

# flutter-author

Template files (`lib/src/theme/`, `lib/src/foundation/`, `test/helpers/`, the catalog shell) and generated files (`lib/src/tokens/*.g.dart`, DESIGN.md's `<!-- generated:* -->` regions, the generated skill's regions) are never edited by hand. You write widgets, their tests and use-cases, and prose. Run commands from the generated repo root.

## Work this way
| You are writing | Files | Load |
|---|---|---|
| A widget from its spec | `packages/<pkg>/lib/src/widgets/{atoms,molecules}/<brand>_<id>.dart`, the barrel `widgets.dart` | `references/conventions.md`, then `references/components/<type>.md` |
| Its tests and goldens | `packages/<pkg>/test/src/widgets/<brand>_<id>{,_golden}_test.dart` | `references/testing.md` |
| Its catalog entry | `apps/widgetbook/lib/use_cases/<id>.dart`, `use_cases.dart` | `references/widgetbook.md` |
| DESIGN.md prose | `DESIGN.md` outside generated regions | `references/design-md.md` |
| Gaps backlog | `docs/gaps.json` | `references/gaps.md` |
| The generated skill | `.claude/skills/<brand>-flutter-ui/` outside generated regions | `references/generated-skill.md` |

Order: widgets (one builder per family, at most `caps.componentBuilders` at once), then `npm run docs` (seeds gaps, renders DESIGN.md and the skill), then prose, then `npm run docs -- --check` and `npm run verify`.

## Rules
- **The spec is the contract.** Read `components/components.json` only, never `research/`. Build exactly the spec's variants, sizes, states, parts, `api` (the constructor) and `behavior` lines. If the spec can't be built as written (a missing token, two lines that contradict), stop and report it; don't invent a value.
- **No Material, no Cupertino.** Import `package:flutter/widgets.dart` (and `services.dart` when needed) only.
- **Tokens only.** Every design value comes from `BrandTheme.of(context)`: no hex, `Color(…)`, raw doubles for sizes or paddings, `Duration`s or `Curve`s in widgets. Layout facts that are not design values (`0`, `1` flex, `double.infinity`) are fine; any other number that is not a design value ends its line with `// drift-ok: <reason>`. `npm run check:drift` enforces this.
- **Foundation, not copies.** Hover/press/focus feedback is `StateLayer`, the keyboard ring is `FocusRing`, interaction is `BrandInteractive`, disabled dims colors with `dimIfDisabled` (never `Opacity`), small controls use `BrandTapTarget`, overlays use `showBrandDialog`/`showBrandSheet`/`BrandToastHost`. Never reimplement them.
- **Every control takes a `WidgetStatesController? statesController`** so goldens and the catalog can force states (D12).
- **Prose:** no brand values in prose, no `TODO`/`TBD`/lorem ipsum anywhere that ships.

## Gate (per widget)
`dart format --set-exit-if-changed .`, `flutter analyze` (no issues), `flutter test` in the package (goldens included, each one looked at) and in `apps/widgetbook`, and `node scripts/checks/no-material.mjs`.

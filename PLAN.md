# Build plan: callsign-flutter

## Context
callsign-brand-forge (installed at `~/.claude/plugins/marketplaces/callsign-brand-forge`) turns websites, apps, Figma files and brand docs into a verified brand-system repo for web: tokens, DESIGN.md, a guidelines site, a linter and a Claude plugin. We want the same thing for Flutter. `/callsign-flutter <url> [figma] [assets] "direction"` should research a brand, settle its tokens **and** its atoms/molecules with the requester, and generate a Very Good monorepo containing a **Material-free** Flutter design system package, a Widgetbook catalog, golden tests, CI, DESIGN.md and a Claude skill that teaches agents to build UIs with it.

Decisions already made by the owner:
- **Independent plugin.** Copy whatever helps from brand-forge; no runtime dependency on it.
- **Fully custom, no Material.** Build on `package:flutter/widgets.dart` only. Importing `material.dart` or `cupertino.dart` in the package is a lint failure.
- **v1 component scope (core set).** Atoms: button (variants), text field, checkbox, radio, switch, chip, badge, avatar, icon, divider, text styles. Molecules: card, list tile, app bar, bottom nav bar, dialog, bottom sheet, toast/snackbar, search field. A component is generated only when there is evidence for it. Anything without evidence becomes a gap.
- **Output.** A Very Good monorepo.

## Architecture: the systems to orchestrate
Same shape as brand-forge (its decisions D01, D06, D07, D09): **the repo root is the plugin**, and an **engine template** gets copied into every generated repo.

| System | Role | Built with |
|---|---|---|
| `commands/callsign-flutter.md` | Orchestrator: phases, gates, caps, `.forge/state.json`, `--config/--yes/--resume` | Claude Code command |
| `skills/flutter-research` | Evidence for tokens **and components** | ported from forge-research, plus a new component reference |
| `skills/flutter-synthesize` | evidence → `tokens.json` + findings review | ported from forge-synthesize |
| `skills/flutter-components` (new) | evidence → `components.json` specs + component review | new |
| `skills/flutter-author` (new) | Write Dart widgets from specs, plus Widgetbook use-cases, goldens and DESIGN.md | new, with one reference per component |
| `agents/source-researcher` | One collector per brand × source | ported |
| `agents/component-builder` (new) | Builds one component family against its spec, then runs analyze/test | new, model: opus |
| `agents/verifier` | Fresh-context check of each phase | ported, with Flutter criteria |
| Figma MCP | Variables, styles, component sets and variant props, screenshots, SVG logos and icons | used in the main session (subagents don't have it) |
| Playwright (Node) | Crawl, computed styles, **per-component crops and forced states** | ported `collect/web.mjs` plus a new `collect/components.mjs` |
| Artifacts (db capability) | Findings review (tokens) and component review (spec vs evidence vs golden render) | ported `findings.html` plus a new page |
| Flutter toolchain | `flutter analyze/test`, `dart format`, alchemist goldens, Widgetbook build; very_good_analysis and very_good_workflows | generated repo |

### The phase pipeline (what `/callsign-flutter` runs)
0. **Preflight and intake.** Check node, flutter, dart, very_good_cli and gh, plus Playwright as an optional extra. Run the AskUserQuestion intake (sources, platforms, light/dark, which brand fonts and icon set, GitHub owner) and write `brand.config.json`. Scaffold `<out>`.
1. **Collect.** Run source-researchers in parallel (web, docs, assets, search). The orchestrator collects Figma itself. **New:** `collect/components.mjs` finds candidate components on each page (buttons, inputs, cards, navs, chips...). For each one it records computed styles for the default, hover, focus, active and disabled states (forced pseudo-states through CDP), padding, gap, radius, border, shadow, the type it uses, and a cropped screenshot. The output is a set of `component` candidates in `evidence.json`.
2. **Synthesize tokens.** Port as-is: summarize, noise and roles, a11y variants, rules as data, the evidence citations, and the findings Artifact. **Adapt** the semantic roles to app UI: surface levels, on-surface, outline, focus ring, state layers (hover/pressed/disabled opacity), error/success/warning/info, a spacing scale, radii, elevation, motion, and type roles (display/headline/title/body/label). Dark mode is a second token set, built only from evidence or derived and flagged `Confirm? yes`.
3. **Specify components.** Cluster the component evidence into `components/components.json` (schema `component.schema.json`): anatomy, variants (for example primary/secondary/ghost/destructive), sizes, and per-state token references. Only token refs are allowed, never literals. Each spec cites its evidence. A **component review Artifact** shows the evidence crops next to the proposed spec. The requester accepts, edits or rejects each one.
4. **Generate.**
   a. A deterministic codegen step (`npm run tokens`) turns `tokens.json` into `packages/<brand>_ui/lib/src/tokens/*.g.dart`, `fonts`/`assets` entries in pubspec, and a contrast report.
   b. Foundation files come from the template. Claude never writes them.
   c. `component-builder` agents (at most 2 at once, split by component family) write each widget from its spec, plus its Widgetbook use-cases and its golden and semantics tests.
   d. `flutter-author` writes DESIGN.md prose, the gaps backlog and the generated Claude skill.
5. **Verify.** `npm run verify` runs `flutter analyze` (very_good_analysis plus a no-Material check), `flutter test` (unit, semantics guidelines, goldens), a token-drift check (no hex or doubles in widgets outside `tokens/`) and a Widgetbook web build. Then a fresh **verifier** agent runs, followed by a **visual review Artifact**: golden renders next to the website or Figma crops. Fix rounds are capped at 2, and anything left becomes a gap.
6. **Publish.** `git init`, an optional `gh repo create --private`, a decision-review doc and a retro in `process-log.md`.

### Generated repo layout
```
<brand>_design_system/
  brand.config.json  research/  tokens/tokens.json  components/components.json
  packages/<brand>_ui/                 # rendered from engine/flutter/template (D14)
    lib/<brand>_ui.dart
    lib/src/tokens/*.g.dart            # generated: colors, typography, spacing, radii, elevation, motion
    lib/src/theme/                     # template: BrandTheme (InheritedWidget), BrandThemeData (lerp, light/dark), BrandApp (WidgetsApp wrapper)
    lib/src/foundation/                # template: interaction states (WidgetStatesController), focus ring, press feedback, overlay helpers (OverlayPortal/PopupRoute), text selection controls, icons
    lib/src/widgets/atoms|molecules/   # authored from specs
    test/  test/goldens/               # alchemist; matrix = component × variant × state × theme
    fonts/  assets/icons/              # copied brand files only, never recreated
  apps/widgetbook/                     # catalog: every use-case, theme + text-scale addons
  DESIGN.md  docs/build/{decisions,process-log,tasks}.md
  .claude/skills/<brand>-flutter-ui/   # generated skill for building UIs with the package
  .github/workflows/ci.yaml            # very_good_workflows
  scripts/                             # copied engine (Node): collect, tokens, validate
```

### What "no Material" costs, and how the foundation covers it
Building on the widgets layer means writing things Material gives you for free. The template covers these once, so component agents never have to:
- **Theme.** `BrandTheme.of(context)` with a `lerp`'d `BrandThemeData` (colors, text styles, spacing, radii, elevation, motion) and an `AnimatedBrandTheme`.
- **App shell.** `BrandApp` wraps `WidgetsApp` with `pageRouteBuilder`, `DefaultTextStyle`, a scroll behavior and localization delegates.
- **Interaction.** `WidgetStatesController`, `WidgetStateProperty` (both in the widgets layer), `FocusableActionDetector`, a focus ring, and press/hover feedback in place of ink ripples.
- **Text input.** `EditableText` with custom `TextSelectionControls` and a cursor and selection colors taken from the tokens.
- **Overlays.** Dialog and sheet routes (`RawDialogRoute` / a custom `PopupRoute` with drag-to-dismiss), and a toast queue on `OverlayPortal`.
- **Accessibility.** `Semantics` on every component. Tests check `meetsGuideline` for text contrast, tap-target size and labeled tap targets, and text-scale goldens run at 1.0 and 2.0.

## What to copy from brand-forge
| Bucket | Files (under `~/.claude/plugins/marketplaces/callsign-brand-forge/`) |
|---|---|
| Copy nearly verbatim | `engine/scripts/collect/{web,assets,sample-image,merge-evidence}.mjs`, `engine/scripts/tokens/{a11y-variant,check-chart}.mjs`, `engine/scripts/validate.mjs` (zero-dep validator), `engine/scripts/preflight.mjs`, `engine/scripts/synthesize/{summarize,findings,apply-findings}.mjs`, `engine/schema/evidence.schema.json`, `skills/forge-research/references/*`, `skills/forge-synthesize/references/{noise,logos,findings-review}.md`, `skills/forge-synthesize/assets/findings.html`, `agents/source-researcher.md`, `scripts/{leak-check,scaffold,validate,test}.mjs`, `fixtures/` (fictional brands), `test/challenge-site`, the `docs/build/*` conventions |
| Adapt | `engine/schema/brand.config.schema.json` (add platforms, darkMode, iconSet, packageName; drop site/office/copilot/canvas), `engine/schema/tokens.schema.json` (app semantic roles, state layers, type roles, elevation), `skills/forge-synthesize/references/roles.md`, `engine/scripts/tokens/build.mjs` (keep resolve + contrast, add a Dart emitter), `agents/verifier.md`, `commands/callsign-brand-forge.md` (phase skeleton, ground rules, caps, state), `engine/templates/*` |
| Drop for v1 | Astro site, Office builders, the HTML/PPTX linter, Copilot export, design canvas, mock-ups, marketing/office plugin skills |

## Milestones for building the plugin (this repo)
Work output-first: **hand-build the target Flutter repo for one fictional fixture brand before automating anything.** That gives a known-good target for codegen and component agents, and a regression fixture.

| # | Milestone | Gate |
|---|---|---|
| M0 | Bootstrap. `.claude-plugin/{plugin,marketplace}.json`, CLAUDE.md (brand-agnostic rule, generated-vs-authored rule), `docs/build/`, leak-check, then port the validator and schemas | `npm run verify` green |
| M1 | **Reference output by hand.** Build the `fernhill` fixture as a complete monorepo: foundation, theme, 3 components (button, text field, card), Widgetbook and goldens | analyze, test and goldens green, with no Material import |
| M2 | Engine template plus scaffold. Extract M1 into `engine/flutter/` (template files with `{{brand}}` placeholders, rendered by `scaffold.mjs`, no `very_good create`, D14) and add the Dart token emitter | Scaffolding each fixture gives a repo where `flutter analyze && flutter test` pass |
| M3 | Research port plus the component collector (`collect/components.mjs`, forced states, crops) and a Figma component-set reference | The collect test against `test/challenge-site` finds button/input/card candidates with their states |
| M4 | Synthesis port plus app roles, then the component spec schema, `flutter-components` skill and component review Artifact | The synthesize suite passes, and fixture specs validate and contain only token refs |
| M5 | `flutter-author`: one reference per core component (anatomy, required states, semantics, golden matrix), the `component-builder` agent, DESIGN.md generation, and the `commands/callsign-flutter.md` orchestrator | Agents rebuild M1's components from specs and the goldens match |
| M6 | Verification: verifier agent, drift and no-Material checks, a11y guideline tests, the visual review Artifact, CI workflow and trigger/output evals (`claude plugin eval`) | Whole-build verifier PASS |
| M7 | A live run on a real site plus Figma file, a retro, and fixes back into the skills | The requester signs off on the review docs |

Live status: `docs/build/tasks.md`.

## Key risks
- **Component extraction from websites is noisy.** Web markup rarely maps cleanly to app components. Mitigations: Figma outranks the web, the component review checkpoint, and evidence-only generation with gaps for the rest.
- **The no-Material scope** (text selection, overlays, a11y) is the biggest engineering cost. It sits in the M1 foundation so it is solved once.
- **Web → mobile translation** (hover states, px → logical pixels, desktop type sizes). Record it as rules and decisions with `Confirm? yes`, never as silent conversions.
- **Golden stability across machines.** Use alchemist CI goldens (Ahem font) plus platform goldens for the visual review only.

## Verification (of the plugin itself)
- `npm run verify`: validate, then leak-check, then tests. The tests run the collectors against the fixture site, scaffold every fixture, and run `flutter analyze` + `flutter test` + `dart run widgetbook` build in each.
- A one-line no-Material check: `grep -r "package:flutter/(material|cupertino)" packages/*/lib` must be empty.
- Trigger and output evals with `claude plugin eval`, as brand-forge does.
- An end-to-end live run in M7: `/callsign-flutter https://<real-site> <figma-url>`. Review the findings, component and visual review Artifacts, and confirm the generated repo's CI passes on GitHub.

# Decision log

One entry per decision. The end-of-build review doc is generated from this file. **Confirm?** = yes means the owner may want to decide differently.

<!-- Keep the heading + fields exactly. -->

### D01 · Independent plugin, ported from callsign-brand-forge
- **Phase:** plan
- **Decision:** callsign-flutter copies what helps from callsign-brand-forge and has no runtime dependency on it.
- **Alternatives:** a module inside brand-forge; depend on brand-forge's engine.
- **Why:** owner chose. Flutter output shares research and synthesis but little else.
- **Cost to change:** high.
- **Confirm?** no (owner chose)

### D02 · Fully custom widgets, no Material or Cupertino
- **Phase:** plan
- **Decision:** generated packages build on `package:flutter/widgets.dart` only; a Material/Cupertino import under `packages/*/lib` fails the build.
- **Alternatives:** theme Material via ThemeData/ThemeExtension; mix Material primitives with custom widgets.
- **Why:** owner chose. Brand fidelity without fighting Material defaults. The cost (text selection, overlays, a11y) is paid once in the M1 foundation.
- **Cost to change:** high.
- **Confirm?** no (owner chose)

### D03 · v1 component scope: core atoms and molecules, evidence-only
- **Phase:** plan
- **Decision:** atoms (button, text field, checkbox, radio, switch, chip, badge, avatar, icon, divider, text styles) and molecules (card, list tile, app bar, bottom nav bar, dialog, bottom sheet, toast/snackbar, search field). A component is generated only with evidence; the rest become gaps.
- **Alternatives:** generate the whole set from defaults; tokens only.
- **Why:** owner chose.
- **Cost to change:** medium.
- **Confirm?** no (owner chose)

### D04 · Output is a Very Good monorepo
- **Phase:** plan
- **Decision:** `packages/<brand>_ui` (very_good create flutter_package), `apps/widgetbook`, very_good_analysis, very_good_workflows CI.
- **Alternatives:** single package; melos workspace with custom tooling.
- **Why:** owner chose.
- **Cost to change:** medium.
- **Confirm?** no (owner chose)

### D05 · The repo root is the plugin; an engine template is copied into each generated repo
- **Phase:** plan
- **Decision:** same shape as brand-forge (its D01/D06): `commands/ skills/ agents/` at the root, `engine/` copied by the scaffold.
- **Alternatives:** plugin in a subdirectory; engine published as a package.
- **Why:** marketplace installs copy only the plugin directory (brand-forge P-04); generated repos must run without Claude.
- **Cost to change:** medium.
- **Confirm?** no

### D06 · One brand per generated package
- **Phase:** M0
- **Decision:** `brand.config.json` holds exactly one brand (`checkConfig` enforces it). The `brands` array and `family` concepts of brand-forge are reduced to a one-item array so ported collectors keep working.
- **Alternatives:** multi-brand families with one package per brand, or one package with brand switching.
- **Why:** keeps v1 simple; Flutter theming across brands is a separate design problem.
- **Cost to change:** medium (schema, intake, scaffold).
- **Confirm?** no (owner confirmed 2026-11-24: one design system per brand)

### D07 · App-UI tokens schema
- **Phase:** M0
- **Decision:** `tokens.json` has `core` literals (palette, font family/weight/size/line-height/letter-spacing, spacing, radius, border width, elevation shadows, opacity, motion duration/easing) and `semantic` references only: color roles (surface levels, on-surface, outline, primary/secondary + on-, focus-ring, error/success/warning/info, scrim), state-layer opacities (hover/pressed/focus/disabled), type roles display/headline/title/body/label × lg/md/sm, plus semantic spacing/radius/elevation/motion aliases. Dark mode is `theme.dark.semantic` overrides, with derived values listed in `$extensions.forge.derived`. Brand-forge's per-brand `brand` section and web layout tokens are dropped.
- **Alternatives:** keep brand-forge's web roles; adopt Material 3's full role set.
- **Why:** maps directly to a `BrandThemeData` the Dart emitter can generate; small enough to fill from website evidence.
- **Cost to change:** medium until M2's emitter exists, high after.
- **Confirm?** no (owner confirmed 2026-11-24)

### D08 · Foundation contract: semantic keys the template may read
- **Phase:** M1
- **Decision:** the template theme and foundation read only keys every brand must have, so `tokens.schema.json` now requires them: `semantic.state.{hover,pressed,focus,disabled,selection,scrim}`, `semantic.spacing.{inset-sm,inset-md,gap-sm,gap-md}`, `semantic.radius.{control,container}`, a new `semantic.border-width.{control,focus-ring}` group, `semantic.elevation.overlay`, `semantic.motion.{state-change,overlay,easing}`, and `md` in `semantic.type.body` and `semantic.type.label`. Other keys stay free and become extra fields.
- **Alternatives:** keep groups free and let the template fall back to defaults (silent literals); generate the foundation per brand.
- **Why:** focus rings, overlays, selection and the app shell need these values, and the foundation is template code that cannot know brand-specific keys. Synthesis (M4) must fill them from evidence or derive and flag them.
- **Cost to change:** medium (schema, emitter, synthesis roles).
- **Confirm?** no (owner confirmed 2026-11-25)

### D09 · Generated token classes and naming
- **Phase:** M1
- **Decision:** one immutable class per group in `lib/src/tokens/*.g.dart`: `BrandPalette` (static core colors), `BrandColors`, `BrandTypography` (+ `BrandFontFamily`), `BrandSpacing`, `BrandRadii`, `BrandBorderWidths`, `BrandElevation`, `BrandStateLayers`, `BrandMotion`, each with `light`/`dark` constants (dark = light where `theme.dark` has no override), `lerp`, `==` and `hashCode`. Fields are core keys then semantic keys, camel-cased; numeric core keys get a group prefix (`space4`, `level1`). Type styles set `leadingDistribution: even` and no color. Theme and foundation use the brand-neutral `Brand*` prefix (template-friendly); components use the brand prefix (`FernhillButton`), since agents author them per brand.
- **Alternatives:** static constants only (no theming or lerp); brand-prefixed theme classes; `ThemeExtension`s (Material).
- **Why:** `BrandThemeData` can lerp and animate, widgets read everything through `BrandTheme.of(context)`, and doc comments carry each token's path for traceability.
- **Cost to change:** high after M2's emitter.
- **Confirm?** no (owner confirmed 2026-11-25)

### D10 · The reference repo is a pub workspace
- **Phase:** M1
- **Decision:** the monorepo root `pubspec.yaml` declares `workspace: [packages/<brand>_ui, apps/widgetbook]`; members use `resolution: workspace` (`very_good create --workspace`). One `flutter pub get` and one `flutter analyze` at the root.
- **Alternatives:** independent packages with path dependencies; melos.
- **Why:** native since Dart 3.6, no extra tool, one lockfile.
- **Cost to change:** low.
- **Confirm?** no

### D11 · Widgetbook catalog without the generator
- **Phase:** M1
- **Decision:** `apps/widgetbook` lists its folders, components and use-cases by hand (`lib/widgetbook.dart`, `lib/use_cases/*.dart`) instead of `widgetbook_generator` + `build_runner`. Addons: a `ThemeAddon<BrandThemeData>` (light/dark), `TextScaleAddon` (1.0 to 2.0) and `AlignmentAddon`. The app may use Material (Widgetbook's chrome does); the package may not.
- **Alternatives:** annotations and `build_runner`.
- **Why:** no code generation step for agents to forget, and the tree is plain data a test can check.
- **Cost to change:** low.
- **Confirm?** no

### D12 · Goldens: alchemist CI goldens only; forced states through WidgetStatesController
- **Phase:** M1
- **Decision:** commit only CI goldens (`platformGoldensConfig.enabled: false`). Every control takes an optional `statesController`, which goldens and the catalog pre-set to show hovered, focused and pressed states. Disabled controls dim their colors by `state.disabled` (`dimIfDisabled`) rather than wrapping in `Opacity`.
- **Alternatives:** platform goldens; simulating gestures in goldens; an `Opacity` layer for disabled.
- **Why:** CI goldens match on every machine. Alchemist's CI renderer drops opacity layers (P-03), so disabled states would be invisible in goldens; dimming colors also avoids a compositing layer.
- **Cost to change:** low.
- **Confirm?** no

### D13 · Toasts are stacked by a host above the navigator, not drawn with OverlayPortal
- **Phase:** M1
- **Decision:** `BrandToastHost` (placed in `BrandApp.builder`) stacks the current toast over the app and queues the rest in a `BrandToastController`. Dialogs use `RawDialogRoute`; sheets use `BrandSheetRoute` (a `PopupRoute` with drag-to-dismiss).
- **Alternatives:** `OverlayPortal`, as PLAN.md suggested.
- **Why:** `OverlayPortal` needs an `Overlay` ancestor, and `BrandApp.builder` sits above the navigator's overlay. A stack at that level already draws over every route and survives navigation.
- **Cost to change:** low.
- **Confirm?** no

### D14 · The scaffold renders its own template; no `very_good create`
- **Phase:** M2
- **Decision:** `scripts/scaffold.mjs` writes the whole monorepo from `engine/flutter/` and never runs `very_good create`. `template/` files are template-owned and rewritten on every scaffold (`--update` included); `seed/` files (widget barrel `lib/src/widgets/widgets.dart`, `apps/widgetbook/lib/use_cases/use_cases.dart`, the package README) are written once and authored afterwards. After rendering, the scaffold re-sorts import runs and pubspec dependency blocks (their order depends on the package names) and runs `dart format`. The generated repo also gets `scripts/` and `schema/` (the engine) and a `package.json` with `tokens`, `validate`, `check:no-material` and `verify`.
- **Alternatives:** `very_good create flutter_package` / `flutter_app --workspace` and then overlay the template, as PLAN.md said.
- **Why:** every file `very_good create` makes is either replaced by the template or stripped (P-08), so it added a CLI dependency, network-dependent version drift and a slower scaffold for nothing. A self-rendered template is deterministic, so the reference repo can be checked byte for byte. very_good_cli stays the source for CI workflows (M6) and the analysis rules (very_good_analysis).
- **Cost to change:** low.
- **Confirm?** no (owner confirmed 2026-11-25; PLAN.md updated)

### D15 · Template code reads only the D08 contract; catalog pages read token maps
- **Phase:** M2
- **Decision:** theme, foundation, their tests and the Widgetbook shell read only D08 keys. Things that vary per brand are read as data: `BrandTypography.roles` (a generated `Map<String, TextStyle>` in token order) drives the Widgetbook type page, and the theme test no longer asserts fernhill facts (light ≠ dark colors, a shared focus ring); the AnimatedBrandTheme test is skipped when the brand has no dark colors. With no `theme.dark` (`darkMode: none`), `BrandThemeData.dark` has the light tokens and a dark brightness, and a generated `BrandTokens.hasDarkTheme` flag (`brand_tokens.g.dart`) makes `BrandApp` resolve `BrandThemeMode.system` to the light theme, so a phone in dark mode still gets the light theme with a light brightness. `BrandThemeMode.dark` still forces the dark set. The default stays `system`: a brand-dependent default made explicit `themeMode: light` arguments redundant for light-only brands (P-14) (owner chose this over leaving it, or requiring a derived dark theme, 2026-11-25).
- **Alternatives:** a generated metadata class (`BrandTokens.hasDarkTheme`); emit the catalog pages per brand.
- **Why:** the second fixture (light-only, sparse type roles) has to analyze and test with the same template.
- **Cost to change:** low.
- **Confirm?** no

### D16 · Contrast report kinds
- **Phase:** M2
- **Decision:** `tokens/contrast.json` lists, per theme: `required` text pairs at 4.5:1 (on-surface on the three surfaces, on-surface-muted, on-primary, on-secondary, on-error, plus every extra `on-<role>`/`<role>` pair the brand defines), `advisory` non-text pairs at 3:1 against `surface` (focus-ring, outline, primary, error), and `forbidden` pairs from `rules.neverTextOn` (reported, never failing). `npm run tokens -- --strict` fails on a required pair; the generated repo's `verify` uses `--strict`.
- **Alternatives:** fail on advisory pairs too; brand-forge's role-derived pair list.
- **Why:** text contrast is a hard a11y floor; non-text contrast is often a brand trade-off and belongs in the findings review (P-07).
- **Cost to change:** low.
- **Confirm?** no (owner confirmed 2026-11-25: warn, and raise failing non-text pairs in the M4 findings review)

### D17 · Text colors for success, warning and info join the foundation contract
- **Phase:** M2
- **Decision:** `semantic.color.on-success`, `on-warning` and `on-info` are required (an addition to D08). The contrast report checks them as required text pairs, and the Widgetbook tokens page shows each status color with its own text color. Both fixtures define them.
- **Alternatives:** pick black or white text by contrast at runtime; keep borrowing `on-primary`.
- **Why:** toasts, badges and banners (M5) put text on status colors, and the text color should come from the brand. The verifier found the catalog borrowing `on-primary`, which can be unreadable. Synthesis (M4) fills them from evidence or derives and flags them.
- **Cost to change:** low now, medium after M4.
- **Confirm?** no (owner chose 2026-11-25)

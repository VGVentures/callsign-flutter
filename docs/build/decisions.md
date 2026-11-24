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

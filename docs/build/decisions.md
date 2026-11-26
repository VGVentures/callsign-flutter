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

### D18 · `test/challenge-site` is the component challenge site; the bot wall is `test/bot-wall-site`
- **Phase:** M3
- **Decision:** the M3 gate's `test/challenge-site` is a new fictional Fernhill web app (home, shop, profile) built to challenge the component collector: three button variants with every state, a `div[role=button]`, a link drawn as a button with no button class, custom checkboxes with a hidden native input, native radios, a `role=switch` with a `::after` thumb, chips, tabs, cards (by class and an `<article>`), list tiles, a closed `<dialog>`, a toast, a phone-only bottom nav, and look-alikes that must be skipped (`btn-group`, `cards`, `card__title`, `vintage`, a `display:none` button). Its expectations live in `test/challenge-site.expected.json`. brand-forge's `test/challenge-site` (a bot-challenge page) is ported as `test/bot-wall-site`, and brand-forge's single-brand site (for the token collector) as `fixtures/fernhill/site` with `fixtures/fernhill/site.expected.json`.
- **Alternatives:** keep brand-forge's name for the bot wall and call the component site something else (the gate in PLAN.md names `test/challenge-site` and expects components there, but in brand-forge that path is the bot wall, which has none).
- **Why:** the gate as written expects button/input/card candidates from `test/challenge-site`; the bot wall can't provide them. Read literally, the name fits a site that challenges the collector.
- **Cost to change:** low (a rename).
- **Confirm?** no (owner confirmed 2026-11-25)

### D19 · How component states are read: forced pseudo-classes, then observed instances, then reverted attributes
- **Phase:** M3
- **Decision:** `collect/components.mjs` clusters candidates by their default-state computed styles (one cluster = one variant) at 1440 and 390 wide. Hover, focus and pressed are forced with `CSS.forcePseudoState` over CDP, with transitions frozen; focus is only forced on focusable elements and only on the control itself. Disabled, selected and error come from an instance already in that state (matched to its variant by class overlap ≥ 0.5 after dropping state tokens), else from setting the attribute (`disabled`, `checked`, `aria-checked/pressed/selected/current`, `aria-invalid`) on the variant's element and reverting it right after the read. Each state records only the changed properties plus a crop; tried states with no change are listed in `unchanged`. A closed native `<dialog>` is opened with `show()` (focus removed) and closed again. Nothing is clicked, typed or submitted.
- **Alternatives:** real pointer and keyboard events (Playwright hover/focus: triggers menus, tooltips and scripts, and leaves the page changed); only observed states (most sites never show a disabled or error state on a public page); screenshot diffs without computed styles (no values for synthesis).
- **Why:** forced pseudo-classes read exactly what the CSS says for each state without running page scripts, and the attribute fallback finds disabled and error styles that public pages rarely show. The `how` field keeps forced and observed evidence apart, so synthesis can weigh them.
- **Cost to change:** low.
- **Confirm?** no (owner confirmed 2026-11-25: setting and reverting attributes in the collector's own browser is allowed)

### D20 · The `component` evidence kind and its value shape
- **Phase:** M3
- **Decision:** a component variant is a `component` candidate whose value matches `$defs.component` in `evidence.schema.json`: `id` (`<type>-<hash>`), `type` (open vocabulary; the collector uses the v1 core set plus `tabs`, `tab`, `nav-item`, `sheet`), `hint`, `why`, `classes`, `viewports`, `box`, `anatomy`, `default.{styles,pseudo,transition,crop}`, `states.<state>.{how,changed,crop,where,native}`, `unchanged`, `onlyIn`, `opened`, and `figma` for Figma-sourced ones. Colors are `#RRGGBB` or `#RRGGBBAA`; lengths stay CSS strings. The validator has no `if/then`, so `checkEvidence` (in `lib/schema.mjs`, run by `validate.mjs` and `merge-evidence.mjs`) checks component values and that crops are repo-relative PNGs. The collector also emits `spacing` (padding, gap) and `size` (control height) candidates read off each variant. Figma component sets and hand-collected components (app screenshots, logged-in apps, docs) use the same shape.
- **Alternatives:** components as a separate file outside evidence.json; one candidate per state.
- **Why:** one shape for every source means M4's spec step reads one kind; merge, ids, citations and redirects work unchanged.
- **Cost to change:** medium after M4.
- **Confirm?** no

### D21 · Every website gets two collectors, and merge-evidence expects both
- **Phase:** M3
- **Decision:** for each configured URL, merge-evidence expects a `<brand>:web:<host>` and a `<brand>:components:<host>` partial and reports a missing one as `failed`. A partial now stands in for an expected source only with the same collector (second id segment), so a components partial can no longer hide a missing web partial of the same URL (it could in brand-forge's matching by ref). Component folders replace a port's `:` with `-` (Windows paths).
- **Alternatives:** fold component collection into `web.mjs` (one crawl, but a 340-line collector doubles and its tests get slower to iterate on); make component collection optional.
- **Why:** the Phase 1 gate must see when component evidence is missing, the same way it sees a failed web source.
- **Cost to change:** low.
- **Confirm?** no

### D22 · Playwright is a dev dependency of the plugin and of every generated repo
- **Phase:** M3
- **Decision:** the plugin's `package.json` and the generated repo's (written by the scaffold) list `playwright` under `devDependencies`, with `preflight`, `collect:web`, `collect:components`, `collect:assets` and `collect:merge` scripts. Without it, the collectors fail with an install hint and every other step runs. The generated `.gitignore` adds `node_modules/` and `.forge-tmp/`. `preflight.mjs` now requires node, git, flutter and dart, and warns for very_good_cli, gh and Playwright.
- **Alternatives:** a global Playwright install; Playwright as a runtime dependency.
- **Why:** CLAUDE.md allows Playwright as the engine's one dependency; collection is a research-time tool, not something the Flutter package needs.
- **Cost to change:** low.
- **Confirm?** no

### D23 · A state counts only when the site's own CSS draws it
- **Phase:** M3 (verifier fix round 1)
- **Decision:** for every state read, the collector also asks CDP (`CSS.getMatchedStylesForNode`) which author-origin rules match the element (its pseudo-elements and ancestors too). A state whose styles changed but matched no new author rule (stylesheet rules, plus inline `style` attributes, which script-driven apps use per state) is the browser's own styling (Chrome's grey disabled text, its focus ring) and goes to `unchanged` and `browserDefault`. A pressed state whose only new rules are the hover ones goes to `unchanged` (the site has no `:active` style). A native checkbox or radio's selected state is kept anyway (`native: true`). Pages are opened with `bypassCSP` so the collector's freeze stylesheet works under a strict `style-src`.
- **Alternatives:** compare against a page with author CSS stripped (two renders per state); keep browser-default states and let synthesis sort them out.
- **Why:** the verifier found UA disabled colors and focus rings recorded as brand states, and pressed crops identical to hover. Synthesis would have turned Chrome's defaults into the brand's tokens.
- **Cost to change:** low.
- **Confirm?** no

### D24 · The synthesis port reviews app tokens, and an edit never breaks "semantic holds references only"
- **Phase:** M4
- **Decision:** `scripts/synthesize/{summarize,findings,apply-findings}.mjs` keep brand-forge's data shape (sections, items, decisions, chat) with app-UI sections: Colors (each light role followed by its `theme.dark` override, and a `roles` preview), Contrast, Typography, State layers, Shape and elevation, Spacing, Motion, Logos, discovered groups, Other rules, "Seen in research". Failing required and advisory contrast pairs from `contrastReport` are read-only `check` items (D16: failing non-text contrast goes to this review). Paths under `$extensions.forge.derived` are marked derived with low confidence. A reviewer's edit of a role changes its core token in place when nothing else references it; otherwise apply-findings adds `core.color.reviewed.<role>` (or a `reviewed-<role>` sibling in other groups) and points the role at it, so roles that shared the value keep it. Numbers accept `px`/`ms`, easing takes four numbers; type roles, shadows, rules and checks go to rework. Brand-forge's per-brand roles, button preview and `assets/fonts` lookup are gone; fonts come from `brand.config.json`. `a11y-variant.mjs` and the OKLCH helpers are ported as-is; `check-chart.mjs` is not (no charts in v1).
- **Alternatives:** write the edited hex into the semantic leaf (brand-forge's fallback; fails `checkTokens` here); always edit the shared core token (silently recolors other roles).
- **Why:** tokens.json must stay valid after every review, and a reviewer changing the focus ring must not change info.
- **Cost to change:** low.
- **Confirm?** no

### D25 · Component specs: `components/components.json`, token maps keyed by part and property
- **Phase:** M4
- **Decision:** `schema/component.schema.json`: `{ version, brand, components: { <id>: spec }, gaps: [{ type, why, evidence?, rejected? }] }`. A spec has `type`, `tier` (atom/molecule), `name` (class suffix), `status` (proposed → accepted/changes; rejected specs move to gaps), `description`, `evidence` (≥ 1 id), `anatomy` (parts, optional, slot), `states`, `foundation` (`stateLayer`: the color key the overlay takes or none; `focus`: ring/tokens/none; `disabled`: dim/tokens/none; `tapTarget`), shared `tokens`, `variants` (each with `tokens`, per-state overrides, `evidence`, `derived`), optional `sizes`, `defaults`, `semantics`, and prose `behavior`, `rules` (evidence-vs-spec differences) and `translations`. Token keys are `<part>.<property>` from a fixed property list that maps each property to one semantic group (`COMPONENT_PROPERTIES`). Builders merge base → default size → variant → state. `checkComponents` checks refs resolve, groups match, parts and states are declared, defaults exist, focus/disabled foundations have their states, and (as warnings) that citations resolve. Validated by `scripts/validate.mjs` (plugin fixtures and generated repos) and by the scaffold before its first write (`--components`).
- **Alternatives:** CSS-like flat style objects per variant; one spec per variant; free-form prose specs for agents.
- **Addendum (verifier round 1):** when several states are active their overrides apply in the order of `states` (a later state wins). `foundation.stateLayer` must name a color property. Applying a review only edits token rows that exist in the spec, and the result must validate before it is written.
- **Why:** M5 builders need a spec they can implement without the evidence, and a reviewer needs to see and change each value. Keyed maps diff and edit cleanly, and the foundation field keeps state drawing in the template (D12) instead of repeating it per spec.
- **Cost to change:** medium after M5 (builders and references read it).
- **Confirm?** no (owner confirmed 2026-11-25)

### D26 · Specs reference semantic tokens only
- **Phase:** M4
- **Decision:** every value in a spec's token maps is `{semantic.…}` or `none`. No literals and no `{core.…}` refs (schema pattern). A style the semantic layer lacks becomes a new semantic role in tokens.json (cited, logged) or a `rules` line; never a literal.
- **Alternatives:** allow core refs (palette colors in widgets).
- **Why:** widgets read `BrandTheme.of(context)`; a core ref would bypass the theme, so dark mode and the findings review could not reach it. It also keeps the "tokens only in widgets" rule checkable from the spec.
- **Cost to change:** low.
- **Confirm?** no

### D27 · A component's evidence id comes from its own id, not its whole value
- **Phase:** M4 (fix to M3, P-21)
- **Decision:** merge-evidence keys `component` candidates on `value.id` (`<type>-<hash of the default look>`, D20), so `id = evidenceId('component', value.id, brand)`. Two sources with the same look merge (counts add; the first value and crops are kept).
- **Alternatives:** strip crop paths before hashing.
- **Why:** crop paths contain the source folder (host and port), so every collection gave every component a new id and broke spec citations.
- **Cost to change:** low.
- **Confirm?** no

### D28 · Fernhill fixture specs describe the M1 reference; evidence differences are written as rules
- **Phase:** M4
- **Decision:** `fixtures/fernhill/components.json` specifies button (5 variants, 2 sizes), text field and card exactly as `fixtures/fernhill/expected` builds them, so M5's gate (rebuild M1 from specs, goldens match) is possible. It cites component evidence from `test/challenge-site`, committed as `fixtures/fernhill/evidence.json` (hosts renamed to `.example`, crops kept only for cited components). Where the site differs from the reference (pill buttons with a darker hover fill, a focus-ring colored field border with a glow, a card shadow that grows on hover), the spec's `rules` say so; the destructive button and filled card have no evidence and are `derived: true`. Other core types are gaps that cite their evidence. north-quay has no component evidence, so its spec file is all gaps.
- **Alternatives:** specs that follow the evidence (the M5 gate could then never match the M1 goldens); regenerate the reference repo from the evidence.
- **Why:** M1 is the known-good target; the fixture's job is to make M5 testable, and the recorded differences exercise the review.
- **Cost to change:** low.
- **Confirm?** no (owner confirmed 2026-11-25: keep the fixture on M1 so the M5 gate can pass)

### D29 · Review pages use their own neutral chrome
- **Phase:** M4
- **Decision:** `skills/flutter-synthesize/assets/findings.html` and `skills/flutter-components/assets/components-review.html` use a neutral system-font, gray-and-blue chrome defined in the page. Brand-forge's findings page embeds its maintainers' own web kit (colors, typeface, named rules); that is not copied. Only the reviewed brand's values (swatches, type samples, previews) are drawn in brand styles.
- **Alternatives:** copy brand-forge's page verbatim, as PLAN.md's "copy nearly verbatim" bucket says.
- **Why:** CLAUDE.md's brand-agnostic rule: a real brand's colors and fonts may not be added to this repo, and leak-check allows hex in review pages, so it would not have caught it (P-22).
- **Cost to change:** low (CSS only).
- **Confirm?** no (owner confirmed 2026-11-25: neutral chrome)

### D30 · Logos stay at the repo root in v1
- **Phase:** M4
- **Decision:** synthesis copies chosen logos to `assets/logos/` with `assets/manifest.min.json` (as brand-forge, one brand), for the findings review, DESIGN.md and the generated skill. They are not bundled into `packages/<pkg>` and no logo widget is generated; a brand with a logo gets a gap.
- **Alternatives:** bundle logos as package assets with a `<Brand>Logo` widget.
- **Why:** a logo widget is outside the v1 core set (D03), and bundling assets needs pubspec and template work that M5 would own.
- **Cost to change:** low.
- **Confirm?** no (owner confirmed 2026-11-25: keep for v1, one gap per brand with a logo)

### D31 · The component review preview is drawn from tokens in HTML; goldens come later
- **Phase:** M4
- **Decision:** the component review page draws an approximate preview of every variant × state from the resolved tokens (state-layer overlay, focus ring, disabled dimming as the foundation does), in light and dark, next to the evidence crops. Golden renders are not available until widgets exist (M5); the side-by-side of goldens and evidence is the M6 visual review.
- **Alternatives:** wait for M5 goldens before any component review.
- **Why:** the requester must settle specs before builders write widgets, and an approximate render is enough to catch a wrong color or radius.
- **Cost to change:** low.
- **Confirm?** no

### D32 · A spec's constructor is an `API:` line in `behavior`
- **Phase:** M5
- **Decision:** every spec states its full constructor as the first `behavior` line, `API: name (type, default), …` in parameter order. Builders follow it exactly; the generated skill's `references/components.md` shows it as the constructor. Fernhill's button and card specs gained one (text-field already had it, P-27).
- **Alternatives:** a structured `api` field in `component.schema.json` (name, type, required, default per parameter) that `checkComponents` could verify; leave the API to builders (then goldens written against one API can't run against another).
- **Why:** the M5 gate runs the reference's golden tests against rebuilt widgets, so the constructor is part of what must match, and builders never see the reference. A prose line needed no schema change before the gate.
- **Cost to change:** low now (three fixture specs, one reference line); medium after real runs produce specs.
- **Confirm?** no (owner confirmed 2026-11-25: keep the prose line for M5; add a structured `api` field in M6 alongside the verifier)
- **Superseded** in M6 by D39: the `API:` line is gone; `api` is a required structured field.

### D33 · The M5 gate runs the reference repo's own tests against rebuilt widgets
- **Phase:** M5
- **Decision:** `scripts/rebuild-gate.mjs prepare` scaffolds fernhill with its specs and no widgets; builders work there. `check` copies the result, adds the reference repo's widget tests and its committed CI goldens under `test/src/reference_gate/`, and runs them without `--update-goldens`. The three golden files gate; the reference behavior tests are reported (they find widgets by tree position). `test/rebuild-gate.test.mjs` proves the harness both ways in `npm test`: the reference widgets pass, and one wrong radius fails only the button goldens.
- **Alternatives:** compare the builders' own golden PNGs with the reference PNGs (their scenarios, labels and layout differ, so pixels never line up); compare Dart source (says nothing about rendering).
- **Why:** "the goldens match" only means something with identical scenarios; the reference tests are those scenarios.
- **Cost to change:** low.
- **Confirm?** no

### D34 · Generated docs: `npm run docs` fills regions; authors write around them
- **Phase:** M5
- **Decision:** `engine/scripts/docs/build.mjs` (in every generated repo as `npm run docs` / `docs:check`): (1) seeds `docs/gaps.json` (`schema/gaps.schema.json`) with every gap it can derive (component gaps, unreviewed specs, derived variants, the foundation limits from P-09, font families without files, unbundled logos (D30), failing contrast, a derived dark theme, failed sources), keyed so authored edits survive, ids stay stable and vanished causes close rather than disappear; (2) creates DESIGN.md (ten numbered sections: overview, color, typography, spacing, shape, states and motion, components, accessibility, usage, gaps) and fills its `<!-- generated:* -->` tables; (3) creates `.claude/skills/<brand>-flutter-ui/SKILL.md` (generated rules and catalog regions, authored recipes) with fully generated `references/components.md` and `references/tokens.md`. `--check` fails on stale or missing files, renumbered headings, a section without prose, and values or placeholders outside regions. It is not part of the generated repo's `npm run verify` yet (a fresh scaffold has no prose); the orchestrator's Phase 4 gate runs it.
- **Alternatives:** brand-forge's YAML front matter plus schema-numbered sections (heavier, built for a guidelines site we dropped); agents write DESIGN.md freehand (values drift from tokens).
- **Why:** values come from tokens and specs, so they can't drift; prose stays human; the gaps backlog has one source for DESIGN.md and the review.
- **Cost to change:** low.
- **Confirm?** no (owner confirmed 2026-11-25: section list and default priorities as proposed)

### D35 · Phase 0 bootstraps the engine before tokens exist
- **Phase:** M5
- **Decision:** `scaffold.mjs --engine-only --config <c> --out <out>` writes the engine, `package.json`, `brand.config.json`, `.forge/state.json` and `docs/build/{decisions,process-log}.md`. A full scaffold accepts a directory that has `.forge/state.json` and no `packages/<pkg>`, keeping research, tokens, specs and records. Both refuse a repo whose package exists.
- **Alternatives:** run collectors from the plugin folder and copy results in later (two roots for every script); scaffold with placeholder tokens (writes Dart that is wrong until Phase 4).
- **Why:** the research and synthesis skills already run every command inside `<out>`; the scaffold required tokens, so Phase 0 could not create it (P-28).
- **Cost to change:** low.
- **Confirm?** no

### D36 · Builders work from the spec alone, one family each
- **Phase:** M5
- **Decision:** `agents/component-builder.md` (opus) builds the spec ids it is given: widget, barrel export, behavior/semantics/guideline tests, goldens (fixed file names and matrix, `references/testing.md`), Widgetbook use-cases. It never reads `research/`, never edits template, generated or input files, and reports every spec line it could not implement literally. The orchestrator groups specs into seven families and fixes spec problems in the spec, then rebuilds that family once.
- **Alternatives:** one builder per component (more agents than the cap allows for 19 types); builders read the evidence crops (specs stop being the contract and the review loses its meaning).
- **Why:** the component review settles specs with the requester; if builders could reinterpret the evidence, the review would not decide what ships.
- **Cost to change:** low.
- **Confirm?** no

### D37 · Until M6's verifier exists, Phase 5 runs its checks in the orchestrator
- **Phase:** M5
- **Decision:** the orchestrator's Phase 5 names the checks (verify, docs:check, no Material, no literals in widgets, every spec has widget + golden + use-case, golden-vs-crop look) and records "no fresh-context verifier" as a gap until `agents/verifier.md` ships with Flutter criteria in M6.
- **Alternatives:** port brand-forge's verifier now with web criteria (wrong checks).
- **Why:** M6 owns the verifier; the command should not name an agent that does not exist without saying what happens meanwhile.
- **Cost to change:** low.
- **Confirm?** no
- **Superseded** in M6: `agents/verifier.md` and `skills/flutter-verify` exist (D44); Phase 5 loads the skill.

### D38 · M1's text field keeps a constant inset; the reference was wrong, not the rebuild
- **Phase:** M5 (gate)
- **Decision:** the reference text field insets its content by `border-width.focus-ring` plus the field padding in every state. Before, it added `focus-ring − current border width`, assuming the border took layout space; a `BoxDecoration` border does not, so the focused and error boxes were 2px shorter than the resting one and the text moved 1px, against the spec's own "the text never moves". The three text-field goldens were regenerated, and the spec's padding line now says how a border behaves in Flutter.
- **Alternatives:** keep M1 and write its shrink into the spec (a known layout bug becomes the contract).
- **Why:** the builder implemented the spec's intent from the spec alone (P-32); the reference must match its spec for the gate to mean anything.
- **Cost to change:** low.
- **Confirm?** no (owner approved 2026-11-25)

### D39 · Component specs carry a structured `api`; a script compares it with the built widget
- **Phase:** M6
- **Decision:** `component.schema.json` requires `api`: the constructor in parameter order, each `{ name, type, required?, default?, description? }` (`super.key` implied, last). `checkComponents` refuses duplicates, a `key` parameter, a required parameter with a default, an optional non-nullable one without a default, and enforces three contract rules: two or more variants need `variant` (type `<Brand><Name>Variant`, default `defaults.variant`), sizes need `size` likewise, and a control with hover, focus or pressed needs `statesController` (`WidgetStatesController?`). An enum default may be bare (`primary`), dotted or qualified. `engine/scripts/checks/api.mjs` (`npm run check:api`, in the generated `verify`) parses each widget's unnamed constructor and fields and reports order, required, type and default differences, missing or extra parameters, `super.key` not last, and a widget missing from the barrel; `--require-all` also fails on unbuilt specs and on a built spec without a behavior test, a golden test, a CI golden per theme or a Widgetbook use-case. The fixture specs' `API:` lines moved into `api`; DESIGN.md's skill reference renders `api` as a Dart signature; the component review page shows it.
- **Alternatives:** keep the prose line and have the verifier read it (no mechanical check; D32's interim); parse Dart with the analyzer (a Dart dependency in a Node engine).
- **Why:** M5's gate showed the constructor is part of what must match (P-30); a structured field is checkable both ways, before builders run and after.
- **Cost to change:** low.
- **Confirm?** no (owner asked for it, D32)

### D40 · Input text color is tested, not golden-checked; the visual review renders platform goldens
- **Phase:** M6
- **Decision:** alchemist's CI renderer draws `EditableText` text as black blocks whatever its color (P-33), so CI goldens can't show input text color or its dimming. Every text input's behavior test asserts `EditableText.style.color` in both themes, enabled and dimmed when disabled (`references/testing.md`; M1's text field gained the test). The template's `flutter_test_config.dart` switches to platform goldens under `--dart-define=CALLSIGN_PLATFORM_GOLDENS=true`, which draw the real colors; they are git-ignored (`goldens/{macos,linux,windows}/`) and used only by the visual review. Committed goldens stay CI-only (D12).
- **Alternatives:** commit platform goldens (they differ per machine); patch alchemist's text rendering; drop the input from goldens.
- **Why:** a test asserts the exact token; the platform render lets a person see it.
- **Cost to change:** low.
- **Confirm?** no

### D41 · `BrandInteractive` sets its own focus semantics
- **Phase:** M6 (template fix, P-33)
- **Decision:** `BrandInteractive` turns off the detector's focus semantics (`includeFocusSemantics: false`) and sets `focusable`, `focused` and `onFocus` on its own `Semantics` node from `onPressed` and `onFocusChange`, owning a `FocusNode` when none is passed. Flutter's `Focus` updates its semantics a frame after `canRequestFocus` changes, so a control disabled by a rebuild was announced as focusable (with a focus action) until something else scheduled a frame. iOS gets no focus action, as `Focus` does. Regression tests: enabled → disabled twice, and the semantics focus action.
- **Alternatives:** a post-frame `setState` (still one frame wrong); `ExcludeFocus` around the detector (same lag).
- **Why:** screen readers read the tree in the frame it is built.
- **Cost to change:** low.
- **Confirm?** no

### D42 · Drift checks: generated files, literals in widgets, barrel imports
- **Phase:** M6
- **Decision:** `engine/scripts/checks/drift.mjs` (`npm run check:drift`, before `npm run tokens` in the generated `verify`, which would otherwise overwrite the evidence): (1) every `lib/src/tokens/*.g.dart` and `tokens/contrast.json` equals what tokens.json produces (missing, extra and edited files fail); (2) under `lib/src/widgets/`, outside comments and strings (string interpolations count as code): no `Color(…)`/`Color.from…`, no `0x…` hex of any length, no `Colors.`, no `FontWeight.wN`/`bold`/`normal`, `fontFamily:` or `Curves.*`, and **no number other than 0 and 1**; a number that is not a design value ends its line with a real comment `// drift-ok: <reason>`, which excuses numbers only; (3) nothing under `lib/` imports the package barrel, by `package:` or relative URI. The template's three barrel imports (doc links) were removed (P-33).
- **Alternatives:** flag numbers only in known design contexts (`EdgeInsets`, `BorderRadius`, `SizedBox`…), which misses a `const gap = 12` and every new API; a custom analyzer lint (a Dart package to maintain).
- **Why:** CLAUDE.md's "tokens only in widgets" was a grep in a prompt; now it fails the build. The strict number rule with a reasoned escape is simple and catches values that context-based rules miss; M1's widgets pass it unchanged. It is a lexical check, not an analyzer: a design value computed from non-literal arithmetic, or a literal hidden in another file the widget imports from outside `widgets/`, gets past it (the verifier reads the widgets too).
- **Cost to change:** low.
- **Confirm?** no (confirmed by the owner 2026-11-25: keep the strict number rule with the `drift-ok` escape)

### D43 · The catalog runs an accessibility sweep over every use-case
- **Phase:** M6
- **Decision:** template `apps/widgetbook/test/catalog_a11y_test.dart` pumps every atom and molecule use-case (knobs at their initial values, a `WidgetbookScope` around `BrandApp`) in each theme the brand has and at text scale 1.0 and 2.0, and requires `textContrastGuideline`, `androidTapTargetGuideline`, `iOSTapTargetGuideline` and `labeledTapTargetGuideline`. Use-cases are centered with no scroll view: Flutter's tap-target guidelines skip targets inside a scrollable, which hid every size failure in the first version (verifier round 1, P-42). A self-test pumps a 20px target and faint text through the same helper and requires both size guidelines and the contrast guideline to fail, so the sweep proves it can fail on every run (and a brand with no widgets still runs one test). Fernhill's 7 use-cases give 28 cases, all passing.
- **Alternatives:** rely on each widget's own guideline test (misses what a use-case composes, and a builder can skip it); run guidelines inside the full Widgetbook shell (its own Material chrome would be checked too).
- **Why:** one template test covers every component a builder adds, with no builder action.
- **Cost to change:** low.
- **Confirm?** no

### D44 · Phase 5 is a skill: checks, verifier agent, visual review
- **Phase:** M6
- **Decision:** `skills/flutter-verify` runs Phase 5: mechanical checks (`api.mjs --require-all`, `npm run verify`, `npm run docs:check`), one `verifier` agent (`agents/verifier.md`, sonnet, read-only, Flutter criteria per phase) with only the repo path and phase, then the visual review Artifact (`assets/visual-review.html`, db + user + assets). `engine/scripts/review/visual.mjs` renders platform goldens and pairs each spec's goldens (by their fixed names) with its cited evidence crops, and raises findings: unbuilt widget, missing CI or size golden, missing text-scale golden, and a container that disappears into the page (page-surface background, no border, and every shadow under 1.1:1 against the surface when blended). `apply-visual.mjs` turns `fix` into `.forge/visual-fixes.json` for one fix round and `gap` into an authored gap (updated in place on rerun); untrusted input is refused (unknown ids and decisions, fix or gap without a note). The generated `verify` also builds the catalog for the web (PLAN.md).
- **Alternatives:** keep Phase 5 inline in the command (D37); compare goldens with crops by pixels (different renderers, sizes and fonts).
- **Why:** the command stays a skeleton; the verifier never sees the builder's conclusions; a person judges the look, the script finds what a person would miss.
- **Cost to change:** low.
- **Confirm?** no

### D45 · Fernhill's elevated card reads a `surface-raised` role
- **Phase:** M6
- **Decision:** (owner, 2026-11-25) fernhill gets an extra semantic color `surface-raised`: `surface` (cream 100) in light, where the card shadow shows, and `surface-container` (roast 700) in dark, where it does not; listed in `$extensions.forge.derived`. The card spec's elevated variant and `FernhillCard` read it; only the dark card golden moved. The token build now also checks `on-surface` against any extra `surface-<name>` role (4.5:1 required), and `flutter-synthesize`'s roles reference lists the role as optional. The visual review's container check keeps its regression case by planting the old spec in `test/visual-review.test.mjs` (P-33).
- **Alternatives:** a dark-only outline on the elevated card; keep it invisible and let generated repos record such cases as gaps.
- **Why:** a shadow is how the light theme raises a card; dark needs a tonal step instead, and a role keeps that a token decision rather than a widget branch.
- **Cost to change:** low.
- **Confirm?** no

### D46 · CI: very_good_workflows for Flutter, a Node job for the engine checks
- **Phase:** M6
- **Decision:** template `.github/workflows/ci.yaml` on pull requests and pushes to main: an `engine` job (Node 22 + Flutter: validate, `check:drift`, strict tokens, no Material, `api.mjs --require-all`, `docs:check`); `VeryGoodOpenSource/very_good_workflows/.github/workflows/flutter_package.yml@v1` for `packages/<pkg>` (`min_coverage: 80`) and `apps/widgetbook` (`min_coverage: 0`), both with `test_optimization: false` (the optimizer moves every test into one file and golden paths are relative to each test); a Widgetbook web build job. Flutter pinned to `3.47.x` (the template needs Dart 3.13 for `const new`).
- **Alternatives:** one hand-written job running `npm run verify` (not Very Good's standard workflow, D04); `min_coverage: 100` (M1 has 100%, but builders' widgets are not held to it yet).
- **Why:** the owner asked for very_good_workflows; the engine checks have no Flutter workflow equivalent.
- **Cost to change:** low.
- **Confirm?** no (confirmed by the owner 2026-11-25: `min_coverage: 80` and the `3.47.x` pin; the workflow has not run on GitHub yet, which is M7's live run)

### D47 · Evals: six trigger cases and one seeded output case
- **Phase:** M6
- **Decision:** `evals/`: trigger cases for the command, `flutter-components`, `flutter-author` and `flutter-verify`; two negatives (a Material app bug fix, a web style guide) that must fire nothing of ours; `output-verify` seeds a built fernhill repo with a raw `12` in the card and a spec `api` default that no longer matches the button (`scripts/eval-seed.mjs built`), and requires a FAIL report naming both, with neither file changed. `test/plugin.test.mjs` checks the suite's structure. No trigger cases for research and synthesis yet (eval budget).
- **Alternatives:** an output case per phase as brand-forge has (each costs a long agent run).
- **Why:** Phase 5 is new in M6 and the one most likely to "helpfully" fix what it should report.
- **Cost to change:** low.
- **Confirm?** no

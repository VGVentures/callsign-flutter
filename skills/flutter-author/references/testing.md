> **Load when:** writing a widget's unit, semantics, accessibility or golden tests.

Tests live in `packages/<pkg>/test/src/widgets/`. Use the template helpers in `test/helpers/helpers.dart` (`pumpBrand`, `themes`, `brandGoldenGroup`, `ringRoom`, `forced`, `goldenStates`); never redefine them. `flutter_test_config.dart` (template) turns platform goldens off: only CI goldens (Ahem text) are committed (D12).

## `<brand>_<id>_test.dart` (behavior)
One `group('<Class>', …)` with a test for each of these that applies:
- **Activation:** tap calls the callback; Tab then Space (or Enter) calls it; a disabled control ignores taps.
- **Each `behavior` line** that is observable: one test per line (disabled when null, expand fills the width, error replaces helper, …).
- **Token wiring:** for each variant, the resolved background, border and foreground equal the theme fields the spec names (read `BrandThemeData.light.colors…`, never literals). Sizes use their text style.
- **Disabled dimming:** a dimmed color equals `layers.dimIfDisabled(color, {WidgetState.disabled})`.
- **Input text color** (text field, search field, anything on `EditableText`): CI goldens draw typed text as black blocks whatever its color, so assert `tester.widget<EditableText>(…).style.color` in both themes, enabled and dimmed when disabled (`pumpAndSettle` after switching themes: the theme change animates). The visual review's platform goldens show the real color.
- **Semantics:** `tester.getSemantics(...)` `matchesSemantics(...)` with the spec's `semantics.role` flags (`isButton`, `isTextField`, `hasCheckedState`/`isChecked`, `hasToggledState`/`isToggled`, `isSelected`, `isLiveRegion`, `hasEnabledState`/`isEnabled`) and label.
- **Accessibility guidelines**, in both themes and every variant × size, with `tester.ensureSemantics()`: `textContrastGuideline`, `androidTapTargetGuideline`, `iOSTapTargetGuideline`, `labeledTapTargetGuideline`. Dispose the handle.

## `<brand>_<id>_golden_test.dart` (alchemist)
Wrap each `goldenTest` in `unawaited(...)`. File names are fixed so the matrix is comparable across runs:
1. **States × variants, per theme** — `fileName: '<brand>_<id>_states_$themeName'`, one per entry in `themes`, `columns:` the number of states. Rows are variants (enum order), columns are states. Scenario names `'<variant> · <state>'`. Use `goldenStates` (enabled, hovered, focused, pressed, disabled) for controls; a component with other states (error, selected, static) defines its own ordered map the same way. Disabled is `onPressed: null` / `enabled: false`, not a forced state. Force the rest with `statesController: forced(states)`. Wrap controls that draw a focus ring in `ringRoom(...)`.
2. **Sizes and slots, text scale 1.0 and 2.0** (components with sizes or icon slots) — `fileName: '<brand>_<id>_sizes_x$scale'`, `textScaleFactor: scale`, light theme.
3. **Text scale 2.0** (components with text and no sizes) — `fileName: '<brand>_<id>_x2.0'`, light theme, the default variant in its main states.
Use short neutral sample text (`'Order'`, `'Name'`); give width-filling components a fixed width (`SizedBox(width: 240)`).

Generate with `flutter test --update-goldens test/src/widgets/<file>`, then open every PNG under `test/src/widgets/goldens/ci/` with Read: Ahem draws text as black boxes, so check shapes, colors, borders, rings and the disabled dimming, not glyphs. A golden is wrong if a state looks identical to enabled when the spec says it differs.

> **Load when:** writing or changing any widget from a spec (before the per-type reference).

## Files and names
- Spec key `text-field`, `name: "TextField"`, brand id `acme` → class `AcmeTextField` in `lib/src/widgets/<tier>s/acme_text_field.dart` (`atoms/` or `molecules/` from `tier`). Add `export '<tier>s/<file>.dart';` to `lib/src/widgets/widgets.dart`, sorted.
- Variants → `enum <Class>Variant` with the spec's variant keys as values, **in the spec's order** (goldens iterate `.values`). Sizes → `enum <Class>Size`, same rule. No enum when the spec has one variant (`standard`) or no sizes.
- Constructor: `const new({...})` (very_good_analysis wants `new`), exactly the spec's `api`: same names, order, types, `required` flags and defaults, then `super.key` (`npm run check:api` compares them). Every public member has a `///` doc comment; doc comments name tokens by path (`` `color.primary` ``), never by value.
- Imports: `package:<pkg>/src/...` paths, sorted (`directives_ordering`); never the package barrel from inside `lib/`.

## From a token ref to Dart
`final theme = BrandTheme.of(context);` then:

| Ref group | Dart | Example |
|---|---|---|
| `{semantic.color.<k>}` | `theme.colors.<camel k>` | `on-surface-muted` → `theme.colors.onSurfaceMuted` |
| `{semantic.type.<role>.<size>}` | `theme.typography.<role><Size>` | `label.lg` → `theme.typography.labelLg` |
| `{semantic.spacing.<k>}` | `theme.spacing.<camel k>` | `gap-md` → `theme.spacing.gapMd` |
| `{semantic.radius.<k>}` | `theme.radii.<k>` | → `BorderRadius.all(Radius.circular(theme.radii.control))` |
| `{semantic.border-width.<k>}` | `theme.borderWidths.<camel k>` | `focus-ring` → `focusRing` |
| `{semantic.elevation.<k>}` | `theme.elevation.<k>` (`List<BoxShadow>`) | `boxShadow: theme.elevation.card` |
| `{semantic.state.<k>}` | `theme.stateLayers.<k>` (an opacity) | `selection` |
| `{semantic.motion.<k>}` | `theme.motion.<camel k>` (`Duration` or `Curve`) | `state-change` → `stateChange` |

Unsure? Each generated field's doc comment is its token path: `grep -n '`semantic.color.on-surface`' lib/src/tokens/*.g.dart`. `none` means omit the property (no fill, no border, no shadow), not a transparent value.

## Resolving a value
Merge in this order (D25): `tokens` → the default size's `tokens` (or the chosen size) → the variant's `tokens` → each active state's overrides, in the order of the spec's `states` (later wins). Then apply the foundation:
- `foundation.stateLayer: "<part>.<color prop>"` → wrap the container in `StateLayer(states:, color: <that resolved color>, borderRadius:)`. `none` → no layer; the states' token maps draw everything.
- `foundation.focus: "ring"` → `FocusRing(visible: states.contains(WidgetState.focused), borderRadius:)` around the state layer. `tokens` → the `focus` state map draws it (a border) and the state layer gets every state except focus. `none` → nothing.
- `foundation.disabled: "dim"` → pass every resolved color through `theme.stateLayers.dimIfDisabled(color, states)`, unless `behavior` limits which parts dim. `tokens` → the `disabled` state map. `none` → the component has no disabled state.
- `foundation.tapTarget: true` → `BrandTapTarget` inside the interactive region, so its padding is tappable and in the semantics node.

## The layer stack of a control
```dart
BrandInteractive(                       // states, activation, focus, cursor, button semantics
  onPressed:, statesController:, focusNode:, autofocus:, semanticLabel:, selected:,
  builder: (context, states) => BrandTapTarget(      // only with tapTarget
    child: FocusRing(visible: states.contains(WidgetState.focused), borderRadius: r,
      child: StateLayer(states: states, color: layerColor, borderRadius: r,
        child: DecoratedBox(decoration: BoxDecoration(color:, borderRadius: r, border:, boxShadow:),
          child: Padding(padding:, child: IconTheme.merge(data: IconThemeData(color: fg, size: iconSizeFor(textStyle)), child: content)))))),
)
```
- A non-interactive form (a card without `onTap`) skips `BrandInteractive`, `FocusRing` and `StateLayer` and returns the `DecoratedBox` alone.
- Text: `textStyle = theme.typography.x.copyWith(color: fg)`; set color on the style, never on a parent `DefaultTextStyle` unless `behavior` says the component sets a default text color for its children (`DefaultTextStyle.merge`).
- Icons in a slot: `IconTheme.merge` with the part's color and `iconSizeFor(<the text style next to it>)`; callers pass `BrandIcon`s. Don't set `applyTextScaling`: icon sizes don't follow text scale in v1 (a known foundation gap, `foundation:icon-text-scale`), and every widget must agree.
- Borders: `Border.all(color:, width:)` only when the resolved `border-color` is not `none`.
- Gaps between parts: `SizedBox(width|height: <gap>)`, never `Row.spacing` mixed with SizedBoxes.
- Text inputs: `EditableText` with `brandTextSelectionControls` and `brandContextMenuBuilder`, wrapped by `TextSelectionGestureDetectorBuilder` (see `components/text-field.md`).

## State that the widget owns
A stateful control (text field, switch) keeps an internal `WidgetStatesController` when none is passed, mirrors facts into it (`disabled` from `enabled`, `error` from `errorText`, `focused` from its `FocusNode`, `selected` from its value) in `initState` and `didUpdateWidget`, rebuilds through `ValueListenableBuilder`, and disposes only what it created. Forced states from a passed controller must still render (goldens rely on it).

## Before you report
`dart format .`, `flutter analyze`, the package tests, the widgetbook tests, `node scripts/checks/no-material.mjs`, and `grep -nE "Color\(|0x[0-9A-Fa-f]{8}|#[0-9a-fA-F]{6}" lib/src/widgets` is empty. Look at every golden PNG you produced with Read.

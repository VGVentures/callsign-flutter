> **Load when:** building a `chip` spec.

- **Kinds** (from the spec's variants or `behavior`): filter (toggles `selected`), input (has a remove button), assist (runs an action). Build only the kinds the spec has.
- **Anatomy:** container (usually `radius.chip` or `pill`), label, optional leading icon or check mark when selected, optional trailing remove button.
- **API core:** `label`, `selected` (filter), `onSelected` / `onPressed`, `onRemove` (input), `leading`, `statesController`, `focusNode`.
- **Build:** the control layer stack (`conventions.md`); `BrandInteractive(selected:)` for filter chips so `WidgetState.selected` picks the selected token map. The remove button is its own focusable, labelled control with a tap target.
- **Semantics:** button with `selected` for filter chips; the remove button is labelled "Remove <label>" unless the spec says otherwise.
- **Goldens:** variants × (goldenStates + selected) per theme; text scale 2.0.

> **Load when:** building a `button` spec.

- **Anatomy:** container, label (one line, ellipsized, centered), optional leading/trailing icon slots. Icons take the label color and `iconSizeFor(labelStyle)`; a `gap` sits between icon and label.
- **States:** hover, focus, pressed, disabled. Usually `stateLayer` on the label color, `focus: ring`, `disabled: dim`, `tapTarget: true`.
- **API core:** `label`, `onPressed` (null disables), `variant`, `size`, `leading`, `trailing`, `expand` (Row `mainAxisSize.max` vs `min`), `statesController`, `focusNode`, `autofocus`. The spec's `api` is the constructor; follow it exactly.
- **Build:** the layer stack in `conventions.md`, content a `Row(mainAxisAlignment: center)` with the label in `Flexible`. Background and border only when not `none`.
- **Semantics:** one node for the whole button, tap-target padding included: `BrandInteractive` gives `button: true` and the label comes from the text. An icon-only button needs `semanticLabel`.
- **Goldens:** states × variants per theme; sizes × (label, icons) plus an `expand` scenario at text scale 1.0 and 2.0.
- **Pitfalls:** the state layer must sit inside the focus ring and outside the padding, or hover shows only behind the text; never `Opacity` for disabled (P-03).

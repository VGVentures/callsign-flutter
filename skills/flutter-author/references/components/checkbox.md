> **Load when:** building a `checkbox` spec.

- **Anatomy:** the box (border, fill when checked), the check mark (or a dash when `value == null` and tristate), optional label to the right.
- **API core:** `value` (`bool?`; null only with `tristate`), `onChanged` (`ValueChanged<bool?>?`; null disables), `tristate` (default false), `label`, `statesController`, `focusNode`, `autofocus`. Tapping cycles false → true → (null when tristate) → false.
- **Build:** `BrandInteractive(selected: value == true, onPressed: () => onChanged(next))`. Draw the mark with a `CustomPainter` using the resolved mark color and `border-width`; no icon font. Selected colors come from the `selected` state map. `tapTarget: true` around the box; the label is part of the same tap region and semantics node.
- **Semantics:** `Semantics(checked: value == true, mixed: value == null, enabled:)`; set `isButton: false` on `BrandInteractive`.
- **Goldens:** rows (unchecked, checked, mixed when tristate) × goldenStates per theme; text scale 2.0 with label.

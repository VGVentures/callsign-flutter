> **Load when:** building a `radio` spec.

- **Anatomy:** outer ring, inner dot when selected, optional label.
- **API core:** generic `<T>`: `value`, `groupValue`, `onChanged` (`ValueChanged<T>?`; null disables), `label`, `statesController`, `focusNode`, `autofocus`. Selected when `value == groupValue`. Tapping a selected radio does nothing.
- **Build:** `BrandInteractive(isButton: false, selected:)`, painter for ring and dot (radius from the spec's `size` tokens), `tapTarget: true`.
- **Semantics:** `Semantics(checked: selected, inMutuallyExclusiveGroup: true, enabled:)`.
- **Goldens:** (unselected, selected) × goldenStates per theme; text scale 2.0 with label.

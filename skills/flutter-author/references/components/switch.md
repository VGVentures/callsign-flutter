> **Load when:** building a `switch` spec.

- **Anatomy:** track, thumb, optional label. Track and thumb colors come from the spec's `selected` state map (`track-color`, `thumb-color`).
- **API core:** `value`, `onChanged` (`ValueChanged<bool>?`; null disables), `label`, `statesController`, `focusNode`, `autofocus`.
- **Build:** `BrandInteractive(isButton: false, selected: value)`; the thumb slides with `AnimatedAlign` over `theme.motion.stateChange` / `theme.motion.easing`. Goldens render the end position (no animation in flight). `tapTarget: true`.
- **Semantics:** `Semantics(toggled: value, enabled:)`.
- **Goldens:** (off, on) × goldenStates per theme; text scale 2.0 with label.
- **Pitfalls:** no drag gesture in v1 unless the spec's `behavior` asks for it; a tap toggles.

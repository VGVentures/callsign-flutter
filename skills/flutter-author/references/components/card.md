> **Load when:** building a `card` spec.

- **Anatomy:** the container (surface color, `radius.container`, border or shadow per variant, `padding`) and the caller's `child` slot. The card sets its content's default text color (`DefaultTextStyle.merge(style: TextStyle(color: ...))`) when the spec says so.
- **Static vs tappable:** without `onTap` it is just the `DecoratedBox` (+ padding): not focusable, no states, no semantics of its own. With `onTap` it gets `BrandInteractive(semanticLabel:)` → `FocusRing` → `StateLayer` (content color) → the same box.
- **API core:** `child`, `variant`, `onTap`, `semanticLabel`, `statesController`, `focusNode`.
- **Shadows:** `boxShadow: theme.elevation.<k>` on the decoration; the shadow sits outside the clip, so don't clip the card.
- **Semantics:** tappable → a button labelled `semanticLabel`.
- **Goldens:** variants × (static, hovered, focused, pressed) per theme, each in `ringRoom` at a fixed width; text scale 2.0 with the default variant static.

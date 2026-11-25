> **Load when:** building a `list-tile` spec.

- **Anatomy:** leading slot (icon, avatar, checkbox), a text column (title one line, optional subtitle up to two lines), trailing slot (icon, switch, meta text). `min-height` from the spec's size tokens; padding and gaps from tokens.
- **API core:** `title`, `subtitle`, `leading`, `trailing`, `onTap` (null → static), `selected`, `enabled`, `statesController`, `focusNode`.
- **Build:** a tappable tile is the control stack without a visible container fill unless the spec has one; the state layer covers the whole row. Selected uses the `selected` token map.
- **Semantics:** one node; the title and subtitle are merged into its label; tappable → button; `selected` flag.
- **Goldens:** (title, title + subtitle, with slots) × goldenStates per theme at a fixed width; text scale 2.0.

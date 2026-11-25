> **Load when:** building a `badge` spec.

- Non-interactive: no `BrandInteractive`, no states except what the variants say (`neutral`, `info`, `success`, `warning`, `error` are typical; colors are their `on-*` text on the role color).
- **Anatomy:** container (pill radius), label (`type.label.sm` typically) or a dot with no label (the `dot` size/variant).
- **API core:** `label` (`String?`; null draws a dot), `variant`, `child` (optional: the badge positions itself over the child's top-end corner with a `Stack` when given).
- **Semantics:** the label is read; a dot needs `semanticLabel` or it is excluded.
- **Goldens:** variants × (label, dot) per theme; text scale 2.0.

> **Load when:** building a `dialog` spec.

- The route, scrim and transition are the foundation's `showBrandDialog`. You build the dialog body widget and a convenience `show<Brand>Dialog(...)` that calls `showBrandDialog(context:, builder:)`.
- **Anatomy:** container (surface, `radius.container`, `elevation.overlay`, padding), optional icon, title, content, actions row (end-aligned brand buttons, `gap` apart). Max width from the spec's `min-width`/size tokens or a `ConstrainedBox` per `behavior`; centered with horizontal margin.
- **API core:** `title`, `content` (String or widget per spec), `actions` (`List<Widget>`), `icon`.
- **Semantics:** `Semantics(scopesRoute: true, namesRoute: true, explicitChildNodes: true, label: title)`; focus moves into the dialog (`FocusScope` autofocus on the first action).
- **Goldens:** the dialog body alone (not the route) per theme; text scale 2.0. Test opening/closing with `showBrandDialog` in a widget test (scrim tap dismisses when `barrierDismissible`).

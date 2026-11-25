> **Load when:** building a `sheet` (bottom sheet) spec.

- The route, scrim, slide-up and drag-to-dismiss are the foundation's `showBrandSheet` / `BrandSheetRoute`. You build the sheet body and `show<Brand>Sheet(...)`.
- **Anatomy:** container (surface, top corners `radius.container`, `elevation.overlay`), optional drag handle (size and color from tokens), title, content; bottom safe-area padding.
- **API core:** `child`, `title`, `showHandle` (default from the spec).
- **Semantics:** `Semantics(scopesRoute: true, namesRoute: true, label: title)`; the handle is excluded or labelled "Drag to dismiss" per spec.
- **Goldens:** the body alone per theme at 390 wide; text scale 2.0. A widget test drags it down to dismiss.

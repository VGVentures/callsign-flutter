> **Load when:** building a `toast` / snackbar spec.

- Queueing, timing and placement are the foundation's `BrandToastHost` / `BrandToastController` (D13). You build the toast body and a helper `show<Brand>Toast(context, message:, ...)` that calls `BrandToastHost.of(context).show(builder, duration:)`.
- **Anatomy:** container (inverse surface usually, radius, elevation, padding), message (up to two lines), optional action (a ghost-style text button in the action color), optional leading icon per variant (`info`, `success`, `warning`, `error`).
- **API core:** `message`, `variant`, `actionLabel`, `onAction`.
- **Semantics:** `Semantics(liveRegion: true, container: true)` so screen readers announce it.
- **Goldens:** variants × (message, message + action) per theme at 390 wide; text scale 2.0. A widget test shows two toasts and checks they appear in order.

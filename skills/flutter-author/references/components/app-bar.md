> **Load when:** building an `app-bar` spec.

- **Anatomy:** container (background, optional bottom border or elevation), leading slot (back button), title, actions slot. Height from the spec's `min-height` token; respects the top safe area with `SafeArea(bottom: false)` / `MediaQuery.paddingOf`.
- **API core:** `title` (String or widget per spec), `leading`, `actions` (`List<Widget>`), `centerTitle`, `variant`. Implements `PreferredSizeWidget` only if the spec asks for it (no Material `Scaffold` to consume it).
- **Back button:** when `leading` is null and `Navigator.canPop`, show a brand icon button labelled "Back" that pops. It uses the brand's back icon if the icon set has one, otherwise the leading slot stays empty (a gap: no back glyph).
- **Semantics:** the title is `Semantics(header: true)`; the bar is `Semantics(container: true, explicitChildNodes: true)`.
- **Goldens:** variants × (title only, back + actions) per theme at a phone width (390); text scale 2.0.

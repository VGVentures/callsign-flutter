> **Load when:** the spec set or brand rules ask for text components (headings, body, labels), or a widget needs a type role.

- Type roles are tokens, not widgets: `theme.typography.<role><Size>` (`displayLg` … `labelSm`). Most widgets just read them.
- Only when the spec has a `text` component: write `<Brand>Text` with named constructors per role (`<Brand>Text.headlineLg('…')`) that pick the style, the color role from the spec (default `on-surface`), `maxLines`, `overflow`, `textAlign`. It is a thin `Text`; no `DefaultTextStyle` overrides.
- **Semantics:** headings set `Semantics(header: true)`.
- **Goldens:** every role in both themes, text scale 1.0 and 2.0.

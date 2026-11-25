> **Load when:** the spec covers icons (`icon` type) or a brand icon set was copied into `assets/icons/`.

- The foundation already has `BrandIcon` (reads `IconTheme`) and `iconSizeFor`. An `icon` spec adds only what the brand defines: the icon set's `IconData` constants (from the brand's own icon font or files, copied by the engine, never redrawn), and sizes as spacing tokens.
- Write `lib/src/widgets/atoms/<brand>_icons.dart` with `abstract final class <Brand>Icons { static const IconData <name> = IconData(<code point>, fontFamily: '<family>', fontPackage: '<pkg>'); }` from the copied font's glyph map. Code points are data from the icon font, not design values.
- No icon files in the repo → there is no icon spec; the gap is recorded instead.
- **Goldens:** a grid of every icon at each size, light and dark.

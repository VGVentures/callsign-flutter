> **Load when:** building a `divider` spec.

- Non-interactive. **Anatomy:** a line, `border-width` thick, `outline-muted`-like color, optional inset (`padding`) at the start.
- **API core:** `axis` (`Axis.horizontal` default), `indent`, `endIndent` (enum or bool flags matching the spec's sizes/variants; no raw doubles from callers unless the spec says so).
- **Build:** `SizedBox(height/width: thickness)` of `ColoredBox`; for a vertical divider, the caller gives the height.
- **Semantics:** excluded.
- **Goldens:** horizontal and vertical, each variant, per theme.

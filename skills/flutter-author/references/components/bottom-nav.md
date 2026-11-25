> **Load when:** building a `bottom-nav` spec (and its `nav-item`s).

- **Anatomy:** container (background, top border or elevation, bottom safe area), 2–5 items. Each item: icon, label, an indicator behind the icon when selected.
- **API core:** `items` (`List<<Brand>NavItem>` with `icon`, `selectedIcon?`, `label`), `currentIndex`, `onTap(int)`, `statesController`s are per item (internal).
- **Build:** a `Row` of `Expanded` items, each a `BrandInteractive(selected: i == currentIndex, isButton: true)` with a state layer over the item. Indicator animates with `theme.motion.stateChange`. Labels one line, ellipsized.
- **Semantics:** each item is a button with `selected` and its label; the container is `Semantics(container: true)`. Add "Tab n of N" via `Semantics(hint:)` only if the spec says so.
- **Goldens:** 3 and 5 items, each selected index states (enabled, hovered, focused, pressed on one item) per theme at 390 wide; text scale 2.0.

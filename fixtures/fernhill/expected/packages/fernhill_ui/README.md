# fernhill_ui

Fernhill Coffee's design system for Flutter, built on `package:flutter/widgets.dart` only (no Material, no Cupertino).

```dart
import 'package:fernhill_ui/fernhill_ui.dart';

void main() => runApp(
  BrandApp(
    home: Center(
      child: FernhillButton(label: 'Order now', onPressed: () {}),
    ),
  ),
);
```

- `BrandApp` replaces `MaterialApp`: theme (light/dark), page routes, scroll behavior, default text and icon styles.
- `BrandTheme.of(context)` gives every token: colors, typography, spacing, radii, border widths, elevation, state layers, motion.
- `lib/src/tokens/*.g.dart` is generated from `tokens/tokens.json`. Do not edit it by hand.

## Develop

```sh
flutter test                   # unit, semantics, guideline and golden tests
flutter test --update-goldens  # after an intended visual change
```

Goldens are alchemist CI goldens (text drawn as blocks) so they match on every machine.

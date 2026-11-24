import 'package:fernhill_ui/fernhill_ui.dart' show BrandThemeDefaults;
import 'package:fernhill_ui/src/theme/brand_theme_defaults.dart'
    show BrandThemeDefaults;
import 'package:flutter/widgets.dart';

/// The icon size that matches one line of [style]: its font size times its
/// line height. Icons next to text use it so they line up with the text.
double iconSizeFor(TextStyle style) =>
    (style.fontSize ?? 0) * (style.height ?? 1);

/// An icon that takes its color and size from the ambient [IconTheme], which
/// [BrandThemeDefaults] and the brand widgets set from tokens.
///
/// The brand's own icon files are copied into `assets/icons/` by the engine;
/// they are never redrawn.
class BrandIcon extends StatelessWidget {
  /// Shows [icon], labelled [semanticLabel] for screen readers.
  const new(this.icon, {this.semanticLabel, super.key});

  /// The glyph to show.
  final IconData icon;

  /// The label read by screen readers; null hides the icon from them.
  final String? semanticLabel;

  @override
  Widget build(BuildContext context) {
    return Icon(icon, semanticLabel: semanticLabel);
  }
}

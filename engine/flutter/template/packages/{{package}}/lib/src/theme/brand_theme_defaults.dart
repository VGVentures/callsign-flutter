import 'package:{{package}}/{{package}}.dart' show BrandApp;
import 'package:{{package}}/src/foundation/icons.dart';
import 'package:{{package}}/src/theme/brand_app.dart' show BrandApp;
import 'package:{{package}}/src/theme/brand_theme.dart';
import 'package:flutter/widgets.dart';

/// Applies the ambient defaults that Material's `Theme` would otherwise give:
/// the surface color, the body text style, icon color and size, and the
/// text-selection colors.
///
/// [BrandApp] adds it for you. Use it directly under a [BrandTheme] when you
/// host brand widgets without [BrandApp] (tests, catalogs, embedding).
class BrandThemeDefaults extends StatelessWidget {
  /// Applies the defaults of the nearest [BrandTheme] to [child].
  const new({required this.child, super.key});

  /// The subtree to style.
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final theme = BrandTheme.of(context);
    final colors = theme.colors;
    final body = theme.typography.bodyMd;
    return ColoredBox(
      color: colors.surface,
      child: DefaultTextStyle(
        style: body.copyWith(color: colors.onSurface),
        child: IconTheme(
          data: IconThemeData(color: colors.onSurface, size: iconSizeFor(body)),
          child: DefaultSelectionStyle(
            cursorColor: colors.primary,
            selectionColor: colors.primary.withValues(
              alpha: theme.stateLayers.selection,
            ),
            child: child,
          ),
        ),
      ),
    );
  }
}

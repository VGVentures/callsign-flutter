import 'package:flutter/widgets.dart';

/// Scroll behavior without Material's glow: Android gets the stretch
/// overscroll effect, other platforms none.
class BrandScrollBehavior extends ScrollBehavior {
  /// Creates the brand scroll behavior.
  const new();

  @override
  Widget buildOverscrollIndicator(
    BuildContext context,
    Widget child,
    ScrollableDetails details,
  ) {
    return switch (getPlatform(context)) {
      TargetPlatform.android => StretchingOverscrollIndicator(
        axisDirection: details.direction,
        clipBehavior: details.decorationClipBehavior ?? Clip.hardEdge,
        child: child,
      ),
      _ => child,
    };
  }
}

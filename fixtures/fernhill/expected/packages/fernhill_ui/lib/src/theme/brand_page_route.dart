import 'package:fernhill_ui/src/theme/brand_theme.dart';
import 'package:fernhill_ui/src/theme/brand_theme_data.dart';
import 'package:flutter/widgets.dart';

/// A full-screen route that fades in over the theme's `motion.overlay`
/// duration with `motion.easing`.
///
/// iOS edge-swipe-to-go-back is not provided (it lives in Cupertino); see the
/// gaps backlog.
class BrandPageRoute<T> extends PageRoute<T> {
  /// Creates a route that shows [builder]'s widget.
  new({
    required this.builder,
    super.settings,
    this.maintainState = true,
    super.fullscreenDialog,
  });

  /// Builds the page.
  final WidgetBuilder builder;

  @override
  final bool maintainState;

  @override
  Color? get barrierColor => null;

  @override
  String? get barrierLabel => null;

  // Read when the route is installed, so the navigator (below BrandApp's
  // theme) is already set.
  @override
  Duration get transitionDuration {
    final context = navigator?.context;
    final theme = context == null
        ? BrandThemeData.light
        : BrandTheme.of(context);
    return theme.motion.overlay;
  }

  @override
  Widget buildPage(
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
  ) {
    return Semantics(
      scopesRoute: true,
      explicitChildNodes: true,
      child: builder(context),
    );
  }

  @override
  Widget buildTransitions(
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    final motion = BrandTheme.of(context).motion;
    return FadeTransition(
      opacity: CurvedAnimation(parent: animation, curve: motion.easing),
      child: child,
    );
  }
}

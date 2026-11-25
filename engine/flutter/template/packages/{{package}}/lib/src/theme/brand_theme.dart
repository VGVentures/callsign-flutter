import 'package:{{package}}/src/theme/brand_theme_data.dart';
import 'package:flutter/widgets.dart';

/// Makes a [BrandThemeData] available to every widget below it.
class BrandTheme extends InheritedTheme {
  /// Provides [data] to [child].
  const new({required this.data, required super.child, super.key});

  /// The theme for this subtree.
  final BrandThemeData data;

  /// The nearest theme, or [BrandThemeData.light] when there is none.
  static BrandThemeData of(BuildContext context) =>
      maybeOf(context) ?? BrandThemeData.light;

  /// The nearest theme, or null when there is none.
  static BrandThemeData? maybeOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<BrandTheme>()?.data;

  @override
  Widget wrap(BuildContext context, Widget child) =>
      BrandTheme(data: data, child: child);

  @override
  bool updateShouldNotify(BrandTheme oldWidget) => data != oldWidget.data;
}

/// A [BrandTheme] that animates to a new [data] over [duration].
///
/// [duration] and [curve] default to the theme's `motion.overlay` and
/// `motion.easing` tokens.
class AnimatedBrandTheme extends StatelessWidget {
  /// Animates [child]'s theme to [data].
  const new({
    required this.data,
    required this.child,
    this.duration,
    this.curve,
    this.onEnd,
    super.key,
  });

  /// The target theme.
  final BrandThemeData data;

  /// The subtree to theme.
  final Widget child;

  /// How long the change takes. Defaults to `motion.overlay`.
  final Duration? duration;

  /// The easing of the change. Defaults to `motion.easing`.
  final Curve? curve;

  /// Called when an animation finishes.
  final VoidCallback? onEnd;

  @override
  Widget build(BuildContext context) {
    return _AnimatedBrandTheme(
      data: data,
      duration: duration ?? data.motion.overlay,
      curve: curve ?? data.motion.easing,
      onEnd: onEnd,
      child: child,
    );
  }
}

class _AnimatedBrandTheme extends ImplicitlyAnimatedWidget {
  const new({
    required this.data,
    required this.child,
    required super.duration,
    super.curve,
    super.onEnd,
  });

  final BrandThemeData data;
  final Widget child;

  @override
  AnimatedWidgetBaseState<_AnimatedBrandTheme> createState() =>
      _AnimatedBrandThemeState();
}

class _AnimatedBrandThemeState
    extends AnimatedWidgetBaseState<_AnimatedBrandTheme> {
  BrandThemeDataTween? _data;

  @override
  void forEachTween(TweenVisitor<dynamic> visitor) {
    _data = visitor(
      _data,
      widget.data,
      (dynamic value) => BrandThemeDataTween(begin: value as BrandThemeData),
    ) as BrandThemeDataTween?;
  }

  @override
  Widget build(BuildContext context) {
    return BrandTheme(data: _data!.evaluate(animation), child: widget.child);
  }
}

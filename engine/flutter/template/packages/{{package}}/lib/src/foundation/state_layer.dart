import 'package:{{package}}/src/theme/brand_theme.dart';
import 'package:{{package}}/src/tokens/tokens.g.dart';
import 'package:flutter/widgets.dart';

/// Maps interaction states to a state-layer opacity.
extension BrandStateLayerOpacity on BrandStateLayers {
  /// The overlay opacity for [states]: pressed, then focused, then hovered.
  /// Disabled controls get none (they are dimmed instead).
  double opacityFor(Set<WidgetState> states) {
    if (states.contains(WidgetState.disabled)) return 0;
    if (states.contains(WidgetState.pressed)) return pressed;
    if (states.contains(WidgetState.focused)) return focus;
    if (states.contains(WidgetState.hovered)) return hover;
    return 0;
  }

  /// [color] dimmed to `state.disabled` when [states] includes
  /// [WidgetState.disabled]; otherwise [color] unchanged.
  ///
  /// Controls dim each color rather than wrapping themselves in an opacity
  /// layer: no extra compositing, and golden tests render it.
  Color dimIfDisabled(Color color, Set<WidgetState> states) =>
      states.contains(WidgetState.disabled)
      ? color.withValues(alpha: color.a * disabled)
      : color;
}

/// Press and hover feedback in place of Material's ink: an overlay of
/// [color] (usually the content color) at the state's opacity, animated over
/// `motion.state-change`.
class StateLayer extends StatelessWidget {
  /// Paints the state layer for [states] over [child].
  const new({
    required this.states,
    required this.color,
    required this.borderRadius,
    required this.child,
    super.key,
  });

  /// The current interaction states.
  final Set<WidgetState> states;

  /// The overlay color, before opacity.
  final Color color;

  /// The shape of the control.
  final BorderRadius borderRadius;

  /// The control.
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final theme = BrandTheme.of(context);
    final opacity = theme.stateLayers.opacityFor(states);
    return AnimatedContainer(
      duration: theme.motion.stateChange,
      curve: theme.motion.easing,
      foregroundDecoration: BoxDecoration(
        color: color.withValues(alpha: opacity),
        borderRadius: borderRadius,
      ),
      child: child,
    );
  }
}

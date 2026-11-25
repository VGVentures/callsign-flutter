import 'package:{{package}}/src/theme/brand_theme.dart';
import 'package:flutter/widgets.dart';

/// Draws the keyboard focus ring around [child] when [visible]: a stroke of
/// `color.focus-ring`, `border-width.focus-ring` wide, one ring-width outside
/// the control so it stays visible on any fill.
///
/// The ring paints outside the child's bounds and does not change layout.
class FocusRing extends StatelessWidget {
  /// Rings [child] when [visible].
  const new({
    required this.visible,
    required this.borderRadius,
    required this.child,
    super.key,
  });

  /// Whether to draw the ring. Pass `states.contains(WidgetState.focused)`.
  final bool visible;

  /// The control's shape; the ring follows it.
  final BorderRadius borderRadius;

  /// The control.
  final Widget child;

  @override
  Widget build(BuildContext context) {
    if (!visible) return child;
    final theme = BrandTheme.of(context);
    return CustomPaint(
      foregroundPainter: _FocusRingPainter(
        color: theme.colors.focusRing,
        width: theme.borderWidths.focusRing,
        borderRadius: borderRadius,
        textDirection: Directionality.maybeOf(context),
      ),
      child: child,
    );
  }
}

class _FocusRingPainter extends CustomPainter {
  const new({
    required this.color,
    required this.width,
    required this.borderRadius,
    required this.textDirection,
  });

  final Color color;
  final double width;
  final BorderRadius borderRadius;
  final TextDirection? textDirection;

  @override
  void paint(Canvas canvas, Size size) {
    // Gap of one ring width, then the stroke centered on the next width.
    final outset = width + width / 2;
    final rrect = borderRadius
        .resolve(textDirection)
        .toRRect(Offset.zero & size)
        .inflate(outset);
    canvas.drawRRect(
      rrect,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = width
        ..color = color,
    );
  }

  @override
  bool shouldRepaint(_FocusRingPainter old) =>
      old.color != color ||
      old.width != width ||
      old.borderRadius != borderRadius ||
      old.textDirection != textDirection;
}

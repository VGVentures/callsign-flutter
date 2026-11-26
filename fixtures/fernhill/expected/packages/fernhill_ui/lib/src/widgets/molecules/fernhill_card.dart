import 'package:fernhill_ui/src/foundation/focus_ring.dart';
import 'package:fernhill_ui/src/foundation/interactive.dart';
import 'package:fernhill_ui/src/foundation/state_layer.dart';
import 'package:fernhill_ui/src/theme/brand_theme.dart';
import 'package:flutter/widgets.dart';

/// The surface treatment of a [FernhillCard].
enum FernhillCardVariant {
  /// `color.surface-raised` with `elevation.card`.
  elevated,

  /// `color.surface-container`, flat.
  filled,

  /// `color.surface` with a `color.outline-muted` border.
  outlined,
}

/// A Fernhill card: a container for related content, optionally tappable.
///
/// Padding is `spacing.inset-md` and the corners `radius.container`. When
/// [onTap] is set the card is a button for screen readers, shows hover,
/// press and focus states, and should get a [semanticLabel].
class FernhillCard extends StatelessWidget {
  /// Creates a card around [child].
  const new({
    required this.child,
    this.variant = FernhillCardVariant.elevated,
    this.onTap,
    this.semanticLabel,
    this.statesController,
    this.focusNode,
    super.key,
  });

  /// The content.
  final Widget child;

  /// The surface treatment.
  final FernhillCardVariant variant;

  /// Makes the card tappable.
  final VoidCallback? onTap;

  /// What screen readers announce for a tappable card.
  final String? semanticLabel;

  /// Observes or forces interaction states (tappable cards only).
  final WidgetStatesController? statesController;

  /// The focus node (tappable cards only).
  final FocusNode? focusNode;

  @override
  Widget build(BuildContext context) {
    final theme = BrandTheme.of(context);
    final c = theme.colors;
    final radius = BorderRadius.all(Radius.circular(theme.radii.container));
    final decoration = BoxDecoration(
      color: switch (variant) {
        FernhillCardVariant.elevated => c.surfaceRaised,
        FernhillCardVariant.filled => c.surfaceContainer,
        FernhillCardVariant.outlined => c.surface,
      },
      borderRadius: radius,
      boxShadow: variant == FernhillCardVariant.elevated
          ? theme.elevation.card
          : null,
      border: variant == FernhillCardVariant.outlined
          ? Border.all(color: c.outlineMuted, width: theme.borderWidths.control)
          : null,
    );
    final content = DecoratedBox(
      decoration: decoration,
      child: Padding(
        padding: EdgeInsets.all(theme.spacing.insetMd),
        child: DefaultTextStyle.merge(
          style: TextStyle(color: c.onSurface),
          child: child,
        ),
      ),
    );
    if (onTap == null) return content;
    return BrandInteractive(
      onPressed: onTap,
      statesController: statesController,
      focusNode: focusNode,
      semanticLabel: semanticLabel,
      builder: (context, states) => FocusRing(
        visible: states.contains(WidgetState.focused),
        borderRadius: radius,
        child: StateLayer(
          states: states,
          color: c.onSurface,
          borderRadius: radius,
          child: content,
        ),
      ),
    );
  }
}

import 'package:fernhill_ui/src/foundation/focus_ring.dart';
import 'package:fernhill_ui/src/foundation/icons.dart';
import 'package:fernhill_ui/src/foundation/interactive.dart';
import 'package:fernhill_ui/src/foundation/state_layer.dart';
import 'package:fernhill_ui/src/foundation/tap_target.dart';
import 'package:fernhill_ui/src/theme/brand_theme.dart';
import 'package:fernhill_ui/src/theme/brand_theme_data.dart';
import 'package:flutter/widgets.dart';

/// The emphasis of a [FernhillButton].
enum FernhillButtonVariant {
  /// Filled with `color.primary`: the one main action on a screen.
  primary,

  /// Filled with `color.secondary`.
  secondary,

  /// Transparent with a `color.outline` border and `color.primary` text.
  outline,

  /// Text only, in `color.primary`.
  ghost,

  /// Filled with `color.error`: deletes or cancels something.
  destructive,
}

/// The size of a [FernhillButton].
enum FernhillButtonSize {
  /// `type.label.md`, `spacing.gap-md` × `spacing.inset-sm` padding.
  small,

  /// `type.label.lg`, `spacing.inset-md` × `spacing.gap-md` padding.
  medium,
}

/// A Fernhill button: a label with optional leading and trailing icons.
///
/// It is disabled when [onPressed] is null. Small buttons keep a 48 × 48
/// tap target.
class FernhillButton extends StatelessWidget {
  /// Creates a button.
  const new({
    required this.label,
    required this.onPressed,
    this.variant = FernhillButtonVariant.primary,
    this.size = FernhillButtonSize.medium,
    this.leading,
    this.trailing,
    this.expand = false,
    this.statesController,
    this.focusNode,
    this.autofocus = false,
    super.key,
  });

  /// The button text.
  final String label;

  /// Called when the button is activated. Null disables it.
  final VoidCallback? onPressed;

  /// The emphasis.
  final FernhillButtonVariant variant;

  /// The size.
  final FernhillButtonSize size;

  /// An icon before the label, sized to the label's line.
  final Widget? leading;

  /// An icon after the label, sized to the label's line.
  final Widget? trailing;

  /// Whether to fill the available width.
  final bool expand;

  /// Observes or forces interaction states.
  final WidgetStatesController? statesController;

  /// The focus node.
  final FocusNode? focusNode;

  /// Whether to take focus when first built.
  final bool autofocus;

  ({Color? background, Color foreground, Color? border}) _colors(
    BrandThemeData theme,
    Set<WidgetState> states,
  ) {
    final c = theme.colors;
    final colors = switch (variant) {
      FernhillButtonVariant.primary => (
        background: c.primary,
        foreground: c.onPrimary,
        border: null,
      ),
      FernhillButtonVariant.secondary => (
        background: c.secondary,
        foreground: c.onSecondary,
        border: null,
      ),
      FernhillButtonVariant.outline => (
        background: null,
        foreground: c.primary,
        border: c.outline,
      ),
      FernhillButtonVariant.ghost => (
        background: null,
        foreground: c.primary,
        border: null,
      ),
      FernhillButtonVariant.destructive => (
        background: c.error,
        foreground: c.onError,
        border: null,
      ),
    };
    Color? dim(Color? color) =>
        color == null ? null : theme.stateLayers.dimIfDisabled(color, states);
    return (
      background: dim(colors.background),
      foreground: dim(colors.foreground)!,
      border: dim(colors.border),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = BrandTheme.of(context);
    final radius = BorderRadius.all(Radius.circular(theme.radii.control));
    final small = size == FernhillButtonSize.small;
    final labelStyle = small
        ? theme.typography.labelMd
        : theme.typography.labelLg;
    final padding = small
        ? EdgeInsets.symmetric(
            horizontal: theme.spacing.gapMd,
            vertical: theme.spacing.insetSm,
          )
        : EdgeInsets.symmetric(
            horizontal: theme.spacing.insetMd,
            vertical: theme.spacing.gapMd,
          );
    final gap = SizedBox(width: theme.spacing.gapSm);

    return BrandInteractive(
      onPressed: onPressed,
      statesController: statesController,
      focusNode: focusNode,
      autofocus: autofocus,
      builder: (context, states) {
        final colors = _colors(theme, states);
        final textStyle = labelStyle.copyWith(color: colors.foreground);
        final content = Row(
          mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            if (leading != null) ...[leading!, gap],
            Flexible(
              child: Text(
                label,
                style: textStyle,
                textAlign: TextAlign.center,
                overflow: TextOverflow.ellipsis,
              ),
            ),
            if (trailing != null) ...[gap, trailing!],
          ],
        );
        // The tap target is inside the interactive region so the padding
        // around a small button is tappable and part of its semantics node.
        return BrandTapTarget(
          child: FocusRing(
            visible: states.contains(WidgetState.focused),
            borderRadius: radius,
            child: StateLayer(
              states: states,
              color: colors.foreground,
              borderRadius: radius,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  color: colors.background,
                  borderRadius: radius,
                  border: colors.border == null
                      ? null
                      : Border.all(
                          color: colors.border!,
                          width: theme.borderWidths.control,
                        ),
                ),
                child: Padding(
                  padding: padding,
                  child: IconTheme.merge(
                    data: IconThemeData(
                      color: colors.foreground,
                      size: iconSizeFor(textStyle),
                    ),
                    child: content,
                  ),
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}

import 'package:{{package}}/src/foundation/interactive.dart';
import 'package:{{package}}/src/foundation/state_layer.dart';
import 'package:{{package}}/src/foundation/tap_target.dart';
import 'package:{{package}}/src/theme/brand_theme.dart';
import 'package:flutter/widgets.dart';

/// Selection handles drawn from tokens, in place of Material's and
/// Cupertino's: a dot of `color.primary` one line-height wide, on a stem
/// that points at the selection edge.
class BrandTextSelectionControls extends TextSelectionControls
    with TextSelectionHandleControls {
  @override
  Size getHandleSize(double textLineHeight) =>
      Size(textLineHeight / 2, textLineHeight);

  @override
  Widget buildHandle(
    BuildContext context,
    TextSelectionHandleType type,
    double textLineHeight, [
    VoidCallback? onTap,
  ]) {
    final color = BrandTheme.of(context).colors.primary;
    final size = getHandleSize(textLineHeight);
    final handle = SizedBox.fromSize(
      size: size,
      child: CustomPaint(painter: _HandlePainter(color)),
    );
    return switch (type) {
      TextSelectionHandleType.collapsed => const SizedBox.shrink(),
      _ => GestureDetector(onTap: onTap, child: handle),
    };
  }

  @override
  Offset getHandleAnchor(TextSelectionHandleType type, double textLineHeight) {
    final size = getHandleSize(textLineHeight);
    // The stem's top touches the bottom of the selected line.
    return Offset(size.width / 2, 0);
  }
}

/// The shared selection-controls instance for brand text inputs.
final TextSelectionControls brandTextSelectionControls =
    BrandTextSelectionControls();

class _HandlePainter extends CustomPainter {
  const new(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()..color = color;
    final radius = size.width / 2;
    final stemWidth = radius / 2;
    canvas
      ..drawRect(
        Rect.fromLTWH(radius - stemWidth / 2, 0, stemWidth, size.height),
        paint,
      )
      ..drawCircle(Offset(radius, size.height - radius), radius, paint);
  }

  @override
  bool shouldRepaint(_HandlePainter old) => old.color != color;
}

/// The default English label for a context-menu button.
///
/// The widgets layer has no localized labels for these (Material keeps them
/// in `MaterialLocalizations`); pass `ContextMenuButtonItem.label` to
/// localize.
String brandContextMenuLabel(ContextMenuButtonItem item) =>
    item.label ??
    switch (item.type) {
      ContextMenuButtonType.cut => 'Cut',
      ContextMenuButtonType.copy => 'Copy',
      ContextMenuButtonType.paste => 'Paste',
      ContextMenuButtonType.selectAll => 'Select all',
      ContextMenuButtonType.delete => 'Delete',
      ContextMenuButtonType.lookUp => 'Look up',
      ContextMenuButtonType.searchWeb => 'Search web',
      ContextMenuButtonType.share => 'Share',
      ContextMenuButtonType.liveTextInput => 'Scan text',
      ContextMenuButtonType.custom => '',
    };

/// The context menu for brand text inputs. Pass it as
/// `EditableText.contextMenuBuilder`.
Widget brandContextMenuBuilder(
  BuildContext context,
  EditableTextState editableTextState,
) {
  return BrandTextSelectionToolbar(
    anchors: editableTextState.contextMenuAnchors,
    buttonItems: editableTextState.contextMenuButtonItems,
  );
}

/// A text-selection toolbar on `color.surface-container-high` with
/// `elevation.overlay`, positioned above the selection when it fits and
/// below it otherwise.
class BrandTextSelectionToolbar extends StatelessWidget {
  /// Shows [buttonItems] at [anchors].
  const new({required this.anchors, required this.buttonItems, super.key});

  /// Where the selection is.
  final TextSelectionToolbarAnchors anchors;

  /// The actions to offer.
  final List<ContextMenuButtonItem> buttonItems;

  @override
  Widget build(BuildContext context) {
    if (buttonItems.isEmpty) return const SizedBox.shrink();
    final theme = BrandTheme.of(context);
    final radius = BorderRadius.all(Radius.circular(theme.radii.control));
    final padding = MediaQuery.paddingOf(context);
    final gap = theme.spacing.gapSm;
    return Padding(
      padding: EdgeInsets.fromLTRB(gap, padding.top + gap, gap, gap),
      child: CustomSingleChildLayout(
        delegate: TextSelectionToolbarLayoutDelegate(
          anchorAbove: anchors.primaryAnchor - Offset(0, gap),
          anchorBelow:
              (anchors.secondaryAnchor ?? anchors.primaryAnchor) +
              Offset(0, gap),
        ),
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: theme.colors.surfaceContainerHigh,
            borderRadius: radius,
            boxShadow: theme.elevation.overlay,
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final item in buttonItems)
                _ToolbarButton(item: item, label: brandContextMenuLabel(item)),
            ],
          ),
        ),
      ),
    );
  }
}

class _ToolbarButton extends StatelessWidget {
  const new({required this.item, required this.label});

  final ContextMenuButtonItem item;
  final String label;

  @override
  Widget build(BuildContext context) {
    final theme = BrandTheme.of(context);
    final radius = BorderRadius.all(Radius.circular(theme.radii.control));
    return BrandInteractive(
      onPressed: item.onPressed,
      builder: (context, states) => StateLayer(
        states: states,
        color: theme.colors.onSurface,
        borderRadius: radius,
        child: BrandTapTarget(
          child: Padding(
            padding: EdgeInsets.symmetric(
              horizontal: theme.spacing.insetMd,
              vertical: theme.spacing.insetSm,
            ),
            child: Text(
              label,
              style: theme.typography.labelMd.copyWith(
                color: theme.colors.onSurface,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

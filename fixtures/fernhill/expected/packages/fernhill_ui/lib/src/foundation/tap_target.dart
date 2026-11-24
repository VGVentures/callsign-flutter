import 'package:flutter/widgets.dart';

/// The smallest tap target, in logical pixels, that the accessibility
/// guidelines accept (Android 48, iOS 44: the larger wins).
///
/// This is an accessibility floor, not a brand value, so it is not a token.
const double kBrandMinTapTarget = 48;

/// Gives [child] a layout size of at least [kBrandMinTapTarget] square,
/// centering it, so small controls still meet the tap-target guidelines.
class BrandTapTarget extends StatelessWidget {
  /// Pads [child] up to the minimum tap target.
  const new({required this.child, super.key});

  /// The control to pad.
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return ConstrainedBox(
      constraints: const BoxConstraints(
        minWidth: kBrandMinTapTarget,
        minHeight: kBrandMinTapTarget,
      ),
      child: Center(widthFactor: 1, heightFactor: 1, child: child),
    );
  }
}

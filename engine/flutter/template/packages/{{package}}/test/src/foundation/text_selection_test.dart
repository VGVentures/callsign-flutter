import 'package:{{package}}/{{package}}.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/helpers.dart';

void main() {
  final controls = BrandTextSelectionControls();

  test('handles are half a line wide and one line tall', () {
    expect(controls.getHandleSize(20), const Size(10, 20));
    expect(
      controls.getHandleAnchor(TextSelectionHandleType.left, 20),
      const Offset(5, 0),
    );
  });

  testWidgets('builds left and right handles; none when collapsed', (
    tester,
  ) async {
    var tapped = 0;
    late Widget left;
    late Widget collapsed;
    await pumpBrand(
      tester,
      Builder(
        builder: (context) {
          left = controls.buildHandle(
            context,
            TextSelectionHandleType.left,
            20,
            () => tapped++,
          );
          collapsed = controls.buildHandle(
            context,
            TextSelectionHandleType.collapsed,
            20,
          );
          return left;
        },
      ),
    );
    expect(collapsed, isA<SizedBox>());
    expect(tester.getSize(find.byWidget(left)), const Size(10, 20));
    await tester.tap(find.byWidget(left));
    expect(tapped, 1);
  });

  test('menu labels default to English and honor custom labels', () {
    String label(ContextMenuButtonType type, [String? custom]) =>
        brandContextMenuLabel(
          ContextMenuButtonItem(onPressed: () {}, type: type, label: custom),
        );
    expect(label(ContextMenuButtonType.copy), 'Copy');
    expect(label(ContextMenuButtonType.selectAll), 'Select all');
    expect(label(ContextMenuButtonType.custom, 'Share recipe'), 'Share recipe');
    for (final type in ContextMenuButtonType.values) {
      expect(label(type), isA<String>());
    }
  });

  testWidgets('toolbar shows the items and runs them', (tester) async {
    var copied = 0;
    await pumpBrand(
      tester,
      BrandTextSelectionToolbar(
        anchors: const TextSelectionToolbarAnchors(
          primaryAnchor: Offset(200, 200),
        ),
        buttonItems: [
          ContextMenuButtonItem(
            onPressed: () => copied++,
            type: ContextMenuButtonType.copy,
          ),
          ContextMenuButtonItem(
            onPressed: () {},
            type: ContextMenuButtonType.paste,
          ),
        ],
      ),
    );
    expect(find.text('Paste'), findsOneWidget);
    await tester.tap(find.text('Copy'));
    expect(copied, 1);
  });

  testWidgets('an empty toolbar renders nothing', (tester) async {
    await pumpBrand(
      tester,
      const BrandTextSelectionToolbar(
        anchors: TextSelectionToolbarAnchors(primaryAnchor: Offset.zero),
        buttonItems: [],
      ),
    );
    expect(find.byType(Row), findsNothing);
  });
}

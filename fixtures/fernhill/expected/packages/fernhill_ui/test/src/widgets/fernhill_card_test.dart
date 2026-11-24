import 'package:fernhill_ui/fernhill_ui.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/helpers.dart';

void main() {
  group('FernhillCard', () {
    BoxDecoration decorationOf(WidgetTester tester) =>
        tester
                .widget<DecoratedBox>(
                  find
                      .descendant(
                        of: find.byType(FernhillCard),
                        matching: find.byType(DecoratedBox),
                      )
                      .first,
                )
                .decoration
            as BoxDecoration;

    testWidgets('variants use their surface tokens', (tester) async {
      const theme = BrandThemeData.light;
      await pumpBrand(tester, const FernhillCard(child: Text('Latte')));
      var d = decorationOf(tester);
      expect(d.color, theme.colors.surface);
      expect(d.boxShadow, theme.elevation.card);

      await pumpBrand(
        tester,
        const FernhillCard(
          variant: FernhillCardVariant.filled,
          child: Text('Latte'),
        ),
      );
      d = decorationOf(tester);
      expect(d.color, theme.colors.surfaceContainer);
      expect(d.boxShadow, isNull);

      await pumpBrand(
        tester,
        const FernhillCard(
          variant: FernhillCardVariant.outlined,
          child: Text('Latte'),
        ),
      );
      d = decorationOf(tester);
      expect((d.border! as Border).top.color, theme.colors.outlineMuted);
    });

    testWidgets('static cards are not buttons', (tester) async {
      await pumpBrand(tester, const FernhillCard(child: Text('Latte')));
      expect(find.byType(BrandInteractive), findsNothing);
    });

    testWidgets('tappable cards are labelled buttons', (tester) async {
      var taps = 0;
      await pumpBrand(
        tester,
        FernhillCard(
          onTap: () => taps++,
          semanticLabel: 'Latte, 4 dollars',
          child: const Text('Latte'),
        ),
      );
      await tester.tap(find.text('Latte'));
      expect(taps, 1);
      expect(
        tester.getSemantics(find.text('Latte')),
        matchesSemantics(
          label: 'Latte, 4 dollars\nLatte',
          isButton: true,
          hasEnabledState: true,
          isEnabled: true,
          isFocusable: true,
          hasTapAction: true,
          hasFocusAction: true,
        ),
      );
    });

    testWidgets('meets the accessibility guidelines', (tester) async {
      final handle = tester.ensureSemantics();
      for (final theme in themes.values) {
        for (final variant in FernhillCardVariant.values) {
          await pumpBrand(
            tester,
            FernhillCard(
              variant: variant,
              onTap: () {},
              semanticLabel: 'Latte',
              child: const Text('Latte'),
            ),
            theme: theme,
          );
          await expectLater(tester, meetsGuideline(textContrastGuideline));
          await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
        }
      }
      handle.dispose();
    });
  });
}

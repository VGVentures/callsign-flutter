import 'package:fernhill_ui/fernhill_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/helpers.dart';

void main() {
  group('FernhillButton', () {
    testWidgets('tap calls onPressed', (tester) async {
      var taps = 0;
      await pumpBrand(
        tester,
        FernhillButton(label: 'Order', onPressed: () => taps++),
      );
      await tester.tap(find.text('Order'));
      expect(taps, 1);
    });

    testWidgets('keyboard activation calls onPressed', (tester) async {
      var taps = 0;
      await pumpBrand(
        tester,
        FernhillButton(label: 'Order', onPressed: () => taps++),
      );
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.sendKeyEvent(LogicalKeyboardKey.space);
      await tester.pump();
      expect(taps, 1);
    });

    testWidgets('disabled is dimmed and ignores taps', (tester) async {
      await pumpBrand(
        tester,
        const FernhillButton(label: 'Order', onPressed: null),
      );
      await tester.tap(find.text('Order'));
      final c = BrandThemeData.light.colors;
      final layers = BrandThemeData.light.stateLayers;
      expect(
        tester.widget<Text>(find.text('Order')).style!.color,
        layers.dimIfDisabled(c.onPrimary, {WidgetState.disabled}),
      );
      expect(
        tester.getSemantics(find.text('Order')),
        matchesSemantics(label: 'Order', isButton: true, hasEnabledState: true),
      );
    });

    testWidgets('variants use their token colors', (tester) async {
      final c = BrandThemeData.light.colors;
      final expected = {
        FernhillButtonVariant.primary: (c.primary, c.onPrimary),
        FernhillButtonVariant.secondary: (c.secondary, c.onSecondary),
        FernhillButtonVariant.outline: (null, c.primary),
        FernhillButtonVariant.ghost: (null, c.primary),
        FernhillButtonVariant.destructive: (c.error, c.onError),
      };
      for (final MapEntry(key: variant, value: (bg, fg)) in expected.entries) {
        await pumpBrand(
          tester,
          FernhillButton(label: 'Go', variant: variant, onPressed: () {}),
        );
        final box = tester.widget<DecoratedBox>(
          find
              .descendant(
                of: find.byType(FernhillButton),
                matching: find.byType(DecoratedBox),
              )
              .last,
        );
        final decoration = box.decoration as BoxDecoration;
        expect(decoration.color, bg, reason: '$variant background');
        expect(
          decoration.border != null,
          variant == FernhillButtonVariant.outline,
          reason: '$variant border',
        );
        expect(
          tester.widget<Text>(find.text('Go')).style!.color,
          fg,
          reason: '$variant foreground',
        );
      }
    });

    testWidgets('small uses label.md, medium label.lg', (tester) async {
      final type = BrandThemeData.light.typography;
      await pumpBrand(
        tester,
        FernhillButton(
          label: 'Go',
          size: FernhillButtonSize.small,
          onPressed: () {},
        ),
      );
      expect(
        tester.widget<Text>(find.text('Go')).style!.fontSize,
        type.labelMd.fontSize,
      );
      await pumpBrand(tester, FernhillButton(label: 'Go', onPressed: () {}));
      expect(
        tester.widget<Text>(find.text('Go')).style!.fontSize,
        type.labelLg.fontSize,
      );
    });

    testWidgets('icons take the label color and line size', (tester) async {
      await pumpBrand(
        tester,
        FernhillButton(
          label: 'Go',
          leading: const BrandIcon(IconData(0xe000)),
          trailing: const BrandIcon(IconData(0xe001)),
          onPressed: () {},
        ),
      );
      final theme = IconTheme.of(tester.element(find.byType(Icon).first));
      expect(theme.color, BrandThemeData.light.colors.onPrimary);
      expect(theme.size, iconSizeFor(BrandThemeData.light.typography.labelLg));
      expect(find.byType(Icon), findsNWidgets(2));
    });

    testWidgets('expand fills the width', (tester) async {
      await pumpBrand(
        tester,
        SizedBox(
          width: 300,
          child: FernhillButton(label: 'Go', expand: true, onPressed: () {}),
        ),
      );
      expect(tester.getSize(find.byType(FernhillButton)).width, 300);
    });

    testWidgets('meets the accessibility guidelines', (tester) async {
      final handle = tester.ensureSemantics();
      for (final theme in themes.values) {
        for (final variant in FernhillButtonVariant.values) {
          for (final size in FernhillButtonSize.values) {
            await pumpBrand(
              tester,
              FernhillButton(
                label: 'Order',
                variant: variant,
                size: size,
                onPressed: () {},
              ),
              theme: theme,
            );
            await expectLater(tester, meetsGuideline(textContrastGuideline));
            await expectLater(
              tester,
              meetsGuideline(androidTapTargetGuideline),
            );
            await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
            await expectLater(
              tester,
              meetsGuideline(labeledTapTargetGuideline),
            );
          }
        }
      }
      handle.dispose();
    });
  });
}

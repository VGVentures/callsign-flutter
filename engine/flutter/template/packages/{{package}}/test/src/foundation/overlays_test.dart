import 'dart:async';

import 'package:{{package}}/{{package}}.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/helpers.dart';

void main() {
  const theme = BrandThemeData.light;
  final scrim = theme.colors.scrim.withValues(alpha: theme.stateLayers.scrim);

  Widget launcher(void Function(BuildContext) open) => Builder(
    builder: (context) => BrandInteractive(
      onPressed: () => open(context),
      builder: (_, _) => const Text('open'),
    ),
  );

  group('showBrandDialog', () {
    testWidgets('shows over a token scrim and dismisses on barrier tap', (
      tester,
    ) async {
      await pumpBrand(
        tester,
        launcher(
          (context) => unawaited(
            showBrandDialog<void>(
              context: context,
              builder: (_) => const Center(child: Text('dialog')),
            ),
          ),
        ),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      expect(find.text('dialog'), findsOneWidget);
      final barrier = tester.widget<ModalBarrier>(
        find.byType(ModalBarrier).last,
      );
      expect(barrier.color, scrim);
      await tester.tapAt(const Offset(4, 4));
      await tester.pumpAndSettle();
      expect(find.text('dialog'), findsNothing);
    });

    testWidgets('returns the popped value', (tester) async {
      String? result;
      await pumpBrand(
        tester,
        launcher((context) async {
          result = await showBrandDialog<String>(
            context: context,
            barrierDismissible: false,
            builder: (context) => Center(
              child: BrandInteractive(
                onPressed: () => Navigator.of(context).pop('ok'),
                builder: (_, _) => const Text('confirm'),
              ),
            ),
          );
        }),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      await tester.tapAt(const Offset(4, 4));
      await tester.pumpAndSettle();
      expect(find.text('confirm'), findsOneWidget);
      await tester.tap(find.text('confirm'));
      await tester.pumpAndSettle();
      expect(result, 'ok');
    });
  });

  group('showBrandSheet', () {
    Future<void> openSheet(
      WidgetTester tester, {
      bool enableDrag = true,
    }) async {
      await pumpBrand(
        tester,
        launcher(
          (context) => unawaited(
            showBrandSheet<void>(
              context: context,
              enableDrag: enableDrag,
              builder: (_) => const SizedBox(
                height: 300,
                width: double.infinity,
                child: Text('sheet'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('open'));
      await tester.pumpAndSettle();
      expect(find.text('sheet'), findsOneWidget);
    }

    testWidgets('slides up over a token scrim', (tester) async {
      await openSheet(tester);
      final route = ModalRoute.of(tester.element(find.text('sheet')))!;
      expect(route, isA<BrandSheetRoute<void>>());
      final sheet = route as BrandSheetRoute<void>;
      expect(sheet.barrierColor, scrim);
      expect(sheet.transitionDuration, theme.motion.overlay);
      expect(tester.getBottomLeft(find.text('sheet')).dy, 600);
    });

    testWidgets('a short drag springs back', (tester) async {
      await openSheet(tester);
      await tester.drag(find.text('sheet'), const Offset(0, 60));
      await tester.pumpAndSettle();
      expect(find.text('sheet'), findsOneWidget);
      expect(tester.getBottomLeft(find.text('sheet')).dy, 600);
    });

    testWidgets('a long drag dismisses', (tester) async {
      await openSheet(tester);
      await tester.drag(find.text('sheet'), const Offset(0, 250));
      await tester.pumpAndSettle();
      expect(find.text('sheet'), findsNothing);
    });

    testWidgets('a fling dismisses', (tester) async {
      await openSheet(tester);
      await tester.fling(find.text('sheet'), const Offset(0, 80), 2000);
      await tester.pumpAndSettle();
      expect(find.text('sheet'), findsNothing);
    });

    testWidgets('drag can be turned off', (tester) async {
      await openSheet(tester, enableDrag: false);
      await tester.drag(find.text('sheet'), const Offset(0, 250));
      await tester.pumpAndSettle();
      expect(find.text('sheet'), findsOneWidget);
    });
  });

  group('toasts', () {
    testWidgets('show one at a time, in order, then hide', (tester) async {
      final controller = BrandToastController();
      addTearDown(controller.dispose);
      await tester.pumpWidget(
        BrandApp(
          themeMode: BrandThemeMode.light,
          builder: (context, child) =>
              BrandToastHost(controller: controller, child: child!),
          home: const SizedBox(),
        ),
      );
      controller
        ..show((_) => const Text('first'))
        ..show(
          (_) => const Text('second'),
          duration: const Duration(seconds: 1),
        );
      await tester.pumpAndSettle();
      expect(find.text('first'), findsOneWidget);
      expect(find.text('second'), findsNothing);
      expect(controller.pending, 1);

      await tester.pump(BrandToastController.defaultDuration);
      await tester.pumpAndSettle();
      expect(find.text('first'), findsNothing);
      expect(find.text('second'), findsOneWidget);

      await tester.pump(const Duration(seconds: 1));
      await tester.pumpAndSettle();
      expect(find.text('second'), findsNothing);
      expect(controller.current, isNull);
    });

    testWidgets('of finds the host controller; dismiss skips ahead', (
      tester,
    ) async {
      late BrandToastController found;
      await tester.pumpWidget(
        BrandApp(
          themeMode: BrandThemeMode.light,
          builder: (context, child) => BrandToastHost(child: child!),
          home: Builder(
            builder: (context) {
              found = BrandToastHost.of(context);
              return const SizedBox();
            },
          ),
        ),
      );
      found.show((_) => const Text('toast'));
      await tester.pumpAndSettle();
      expect(find.text('toast'), findsOneWidget);
      found.dismiss();
      await tester.pumpAndSettle();
      expect(find.text('toast'), findsNothing);
    });

    testWidgets('swapping controllers moves the listener', (tester) async {
      final a = BrandToastController();
      final b = BrandToastController();
      addTearDown(a.dispose);
      addTearDown(b.dispose);
      Widget host(BrandToastController c) => BrandApp(
        themeMode: BrandThemeMode.light,
        builder: (context, child) =>
            BrandToastHost(controller: c, child: child!),
        home: const SizedBox(),
      );
      await tester.pumpWidget(host(a));
      await tester.pumpWidget(host(b));
      b.show((_) => const Text('from b'));
      await tester.pumpAndSettle();
      expect(find.text('from b'), findsOneWidget);
      b.dismiss();
      await tester.pumpAndSettle();
    });
  });
}

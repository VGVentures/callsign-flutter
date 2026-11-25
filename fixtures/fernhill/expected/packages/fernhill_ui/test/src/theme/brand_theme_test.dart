import 'package:fernhill_ui/fernhill_ui.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

/// Whether the brand's tokens give dark mode its own colors (`theme.dark`).
/// Without it, dark is the light set with a dark brightness.
final hasDarkColors = BrandThemeData.light.colors != BrandThemeData.dark.colors;

void main() {
  group('BrandThemeData', () {
    const light = BrandThemeData.light;
    const dark = BrandThemeData.dark;

    test('light and dark carry their brightness', () {
      expect(light.brightness, Brightness.light);
      expect(dark.brightness, Brightness.dark);
    });

    test('lerp returns the ends at 0 and 1', () {
      expect(BrandThemeData.lerp(light, dark, 0), light);
      expect(BrandThemeData.lerp(light, dark, 1), dark);
      expect(BrandThemeData.lerp(light, light, 0.5), same(light));
    });

    test('lerp blends every group at 0.5', () {
      final mid = BrandThemeData.lerp(light, dark, 0.5);
      expect(mid.colors, light.colors.lerp(dark.colors, 0.5));
      expect(mid.typography, light.typography.lerp(dark.typography, 0.5));
      expect(mid.spacing, light.spacing.lerp(dark.spacing, 0.5));
      expect(mid.radii, light.radii.lerp(dark.radii, 0.5));
      expect(mid.borderWidths, light.borderWidths.lerp(dark.borderWidths, 0.5));
      expect(mid.elevation, light.elevation.lerp(dark.elevation, 0.5));
      expect(mid.stateLayers, light.stateLayers.lerp(dark.stateLayers, 0.5));
      expect(mid.motion, light.motion.lerp(dark.motion, 0.5));
    });

    test('copyWith replaces one group and keeps the rest', () {
      final copy = light.copyWith(
        brightness: Brightness.dark,
        colors: dark.colors,
      );
      expect(copy.brightness, Brightness.dark);
      expect(copy.colors, dark.colors);
      expect(copy.typography, light.typography);
      expect(copy, isNot(light));
      expect(light.copyWith(), light);
      expect(light.copyWith().hashCode, light.hashCode);
    });

    test('BrandThemeDataTween lerps', () {
      final tween = BrandThemeDataTween(begin: light, end: dark);
      expect(tween.lerp(1), dark);
    });

    test('debugFillProperties lists brightness', () {
      final builder = DiagnosticPropertiesBuilder();
      light.debugFillProperties(builder);
      expect(builder.properties.map((p) => p.name), contains('brightness'));
    });
  });

  group('BrandTheme', () {
    testWidgets('of falls back to light without an ancestor', (tester) async {
      late BrandThemeData found;
      await tester.pumpWidget(
        Builder(
          builder: (context) {
            found = BrandTheme.of(context);
            return const SizedBox();
          },
        ),
      );
      expect(found, BrandThemeData.light);
    });

    testWidgets('of returns the nearest data and wrap copies it', (
      tester,
    ) async {
      late BrandThemeData found;
      late Widget wrapped;
      await tester.pumpWidget(
        BrandTheme(
          data: BrandThemeData.dark,
          child: Builder(
            builder: (context) {
              found = BrandTheme.of(context);
              wrapped = context
                  .findAncestorWidgetOfExactType<BrandTheme>()!
                  .wrap(context, const SizedBox());
              return const SizedBox();
            },
          ),
        ),
      );
      expect(found, BrandThemeData.dark);
      expect(wrapped, isA<BrandTheme>());
    });

    testWidgets(
      'AnimatedBrandTheme animates between themes',
      skip: !hasDarkColors,
      (tester) async {
        late BrandThemeData found;
        Widget app(BrandThemeData data) => AnimatedBrandTheme(
          data: data,
          child: Builder(
            builder: (context) {
              found = BrandTheme.of(context);
              return const SizedBox();
            },
          ),
        );
        await tester.pumpWidget(app(BrandThemeData.light));
        await tester.pumpWidget(app(BrandThemeData.dark));
        await tester.pump(BrandThemeData.dark.motion.overlay ~/ 2);
        expect(
          found.colors.surface,
          isNot(BrandThemeData.light.colors.surface),
        );
        expect(found.colors.surface, isNot(BrandThemeData.dark.colors.surface));
        await tester.pumpAndSettle();
        expect(found, BrandThemeData.dark);
      },
    );
  });

  group('BrandApp', () {
    Future<BrandThemeData> themeOf(
      WidgetTester tester,
      BrandThemeMode mode,
    ) async {
      late BrandThemeData found;
      await tester.pumpWidget(
        BrandApp(
          themeMode: mode,
          home: Builder(
            builder: (context) {
              found = BrandTheme.of(context);
              return const SizedBox();
            },
          ),
        ),
      );
      await tester.pumpAndSettle();
      return found;
    }

    testWidgets('themeMode picks the theme', (tester) async {
      expect(await themeOf(tester, BrandThemeMode.light), BrandThemeData.light);
      expect(await themeOf(tester, BrandThemeMode.dark), BrandThemeData.dark);
    });

    testWidgets('system mode follows the platform if the brand has dark', (
      tester,
    ) async {
      tester.platformDispatcher.platformBrightnessTestValue = Brightness.dark;
      addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
      expect(
        await themeOf(tester, BrandThemeMode.system),
        BrandTokens.hasDarkTheme ? BrandThemeData.dark : BrandThemeData.light,
      );
    });

    testWidgets('sets ambient text and icon styles from tokens', (
      tester,
    ) async {
      late TextStyle text;
      late IconThemeData icon;
      await tester.pumpWidget(
        BrandApp(
          themeMode: BrandThemeMode.light,
          home: Builder(
            builder: (context) {
              text = DefaultTextStyle.of(context).style;
              icon = IconTheme.of(context);
              return const SizedBox();
            },
          ),
        ),
      );
      const theme = BrandThemeData.light;
      expect(text.fontSize, theme.typography.bodyMd.fontSize);
      expect(text.color, theme.colors.onSurface);
      expect(icon.color, theme.colors.onSurface);
      expect(icon.size, iconSizeFor(theme.typography.bodyMd));
    });

    testWidgets('pushes BrandPageRoutes that fade over motion.overlay', (
      tester,
    ) async {
      final key = GlobalKey<NavigatorState>();
      await tester.pumpWidget(
        BrandApp(
          navigatorKey: key,
          themeMode: BrandThemeMode.light,
          builder: (context, child) => child!,
          routes: {
            '/': (_) => const Text('home'),
            '/next': (_) => const Text('next'),
          },
        ),
      );
      key.currentState!.pushNamed('/next');
      await tester.pump();
      await tester.pump(BrandThemeData.light.motion.overlay ~/ 2);
      final fade = tester.widget<FadeTransition>(
        find
            .ancestor(
              of: find.text('next'),
              matching: find.byType(FadeTransition),
            )
            .first,
      );
      expect(fade.opacity.value, inExclusiveRange(0, 1));
      await tester.pumpAndSettle();
      expect(find.text('next'), findsOneWidget);
      final route = ModalRoute.of(tester.element(find.text('next')))!;
      expect(route, isA<BrandPageRoute<dynamic>>());
      expect(
        (route as BrandPageRoute).transitionDuration,
        BrandThemeData.light.motion.overlay,
      );
    });

    testWidgets('debugFillProperties lists themeMode', (tester) async {
      final builder = DiagnosticPropertiesBuilder();
      const BrandApp().debugFillProperties(builder);
      expect(builder.properties.map((p) => p.name), contains('themeMode'));
    });
  });

  group('BrandScrollBehavior', () {
    for (final platform in [TargetPlatform.android, TargetPlatform.iOS]) {
      testWidgets('overscroll on ${platform.name}', (tester) async {
        debugDefaultTargetPlatformOverride = platform;
        await tester.pumpWidget(
          BrandApp(
            themeMode: BrandThemeMode.light,
            home: ListView(children: const [Text('a')]),
          ),
        );
        expect(
          find.byType(StretchingOverscrollIndicator),
          platform == TargetPlatform.android ? findsOneWidget : findsNothing,
        );
        debugDefaultTargetPlatformOverride = null;
      });
    }
  });
}

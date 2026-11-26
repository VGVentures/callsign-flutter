import 'package:{{package}}/{{package}}.dart';
import 'package:{{brand}}_widgetbook/use_cases/use_cases.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:widgetbook/widgetbook.dart';

// TEMPLATE. The accessibility sweep: every atom and molecule use-case in the
// catalog, in each theme the brand has and at text scale 1.0 and 2.0, must
// meet Flutter's text-contrast, tap-target and labeled-tap-target guidelines.
// Widget tests check each component on its own; this catches what a use-case
// composes. Knobs take their initial values. No scroll view: the tap-target
// guidelines skip targets inside a scrollable.

final _themes = <String, BrandThemeData>{
  'light': BrandThemeData.light,
  if (BrandTokens.hasDarkTheme) 'dark': BrandThemeData.dark,
};

const _guidelines = <AccessibilityGuideline>[
  textContrastGuideline,
  androidTapTargetGuideline,
  iOSTapTargetGuideline,
  labeledTapTargetGuideline,
];

Future<void> _pump(
  WidgetTester tester,
  BrandThemeData theme,
  double scale,
  WidgetBuilder builder,
) async {
  tester.view.physicalSize = const Size(1600, 2400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    WidgetbookScope(
      state: WidgetbookState(root: WidgetbookRoot(children: const [])),
      child: BrandApp(
        theme: theme,
        themeMode: BrandThemeMode.light,
        home: MediaQuery.withClampedTextScaling(
          minScaleFactor: scale,
          maxScaleFactor: scale,
          child: Center(child: Builder(builder: builder)),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

/// The guidelines a pumped tree fails, by name.
Future<List<String>> _failing(WidgetTester tester) async {
  final handle = tester.ensureSemantics();
  try {
    return [
      for (final guideline in _guidelines)
        if (!(await guideline.evaluate(tester)).passed) guideline.description,
    ];
  } finally {
    // Not addTearDown: the binding checks for live handles before tear-downs
    // run.
    handle.dispose();
  }
}

void main() {
  testWidgets('the sweep catches a small target and low-contrast text', (
    tester,
  ) async {
    await _pump(
      tester,
      BrandThemeData.light,
      1,
      (context) => GestureDetector(
        onTap: () {},
        child: Semantics(
          label: 'Too small',
          child: const SizedBox.square(dimension: 20),
        ),
      ),
    );
    expect(await _failing(tester), hasLength(2)); // Android and iOS sizes
    await _pump(
      tester,
      BrandThemeData.light,
      1,
      (context) => Text(
        'Faint',
        style: TextStyle(
          color: BrandTheme.of(context).colors.surface.withValues(alpha: 0.1),
        ),
      ),
    );
    expect(await _failing(tester), hasLength(1));
  });

  for (final component in [...atomComponents, ...moleculeComponents]) {
    for (final useCase in component.useCases) {
      for (final MapEntry(key: themeName, value: theme) in _themes.entries) {
        for (final scale in const [1.0, 2.0]) {
          testWidgets(
            '${component.name} / ${useCase.name} / $themeName / x$scale',
            (tester) async {
              await _pump(tester, theme, scale, useCase.builder);
              expect(await _failing(tester), isEmpty);
            },
          );
        }
      }
    }
  }
}

import 'package:{{package}}/{{package}}.dart';
import 'package:{{brand}}_widgetbook/use_cases/use_cases.dart';
import 'package:{{brand}}_widgetbook/widgetbook.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:widgetbook/widgetbook.dart';

void main() {
  testWidgets('the catalog builds', (tester) async {
    tester.view.physicalSize = const Size(1600, 1000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(const {{Brand}}Widgetbook());
    await tester.pumpAndSettle();
    expect(find.byType(Widgetbook), findsOneWidget);
  });

  test('every component has at least one use-case', () {
    Iterable<WidgetbookComponent> components(List<WidgetbookNode> nodes) =>
        nodes.expand(
          (n) => n is WidgetbookComponent
              ? [n]
              : components(n.children ?? const []),
        );
    final all = components({{Brand}}Widgetbook.directories).toList();
    expect(
      all.map((c) => c.name),
      containsAll([...atomComponents, ...moleculeComponents].map((c) => c.name)),
    );
    for (final c in all) {
      expect(c.useCases, isNotEmpty, reason: c.name);
    }
  });

  testWidgets('the light theme is the default addon theme', (tester) async {
    final theme = {{Brand}}Widgetbook.addons
        .whereType<ThemeAddon<BrandThemeData>>()
        .single;
    expect(theme.themes.first.data, BrandThemeData.light);
  });
}

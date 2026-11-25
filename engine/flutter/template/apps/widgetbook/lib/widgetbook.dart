import 'package:{{package}}/{{package}}.dart';
import 'package:{{brand}}_widgetbook/use_cases/tokens.dart';
import 'package:{{brand}}_widgetbook/use_cases/use_cases.dart';
import 'package:flutter/widgets.dart';
import 'package:widgetbook/widgetbook.dart';

/// The catalog of every {{package}} use-case.
class {{Brand}}Widgetbook extends StatelessWidget {
  /// Creates the catalog.
  const new({super.key});

  /// The catalog tree: tokens first, then atoms and molecules.
  static final List<WidgetbookNode> directories = [
    WidgetbookFolder(name: 'Tokens', children: tokenComponents),
    WidgetbookFolder(name: 'Atoms', children: atomComponents),
    WidgetbookFolder(name: 'Molecules', children: moleculeComponents),
  ];

  /// Theme and text-scale switches.
  static final List<WidgetbookAddon> addons = [
    ThemeAddon<BrandThemeData>(
      themes: const [
        WidgetbookTheme(name: 'Light', data: BrandThemeData.light),
        WidgetbookTheme(name: 'Dark', data: BrandThemeData.dark),
      ],
      themeBuilder: (context, theme, child) => BrandTheme(
        data: theme,
        child: BrandThemeDefaults(child: child),
      ),
    ),
    TextScaleAddon(min: 1, divisions: 4),
    AlignmentAddon(),
  ];

  @override
  Widget build(BuildContext context) {
    return Widgetbook(
      directories: directories,
      addons: addons,
      appBuilder: (context, child) =>
          BrandApp(debugShowCheckedModeBanner: false, home: child),
    );
  }
}

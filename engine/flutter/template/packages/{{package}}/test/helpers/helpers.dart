import 'package:alchemist/alchemist.dart';
import 'package:{{package}}/{{package}}.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

/// The two themes every golden is rendered in.
const themes = <String, BrandThemeData>{
  'light': BrandThemeData.light,
  'dark': BrandThemeData.dark,
};

/// Pumps [child] centered in a [BrandApp] with [theme].
Future<void> pumpBrand(
  WidgetTester tester,
  Widget child, {
  BrandThemeData theme = BrandThemeData.light,
}) {
  return tester.pumpWidget(
    BrandApp(
      theme: theme,
      themeMode: BrandThemeMode.light,
      home: Center(child: child),
    ),
  );
}

/// A golden group themed with [theme], with room around each scenario for
/// focus rings.
Widget brandGoldenGroup({
  required BrandThemeData theme,
  required List<GoldenTestScenario> children,
  int? columns,
}) {
  return BrandTheme(
    data: theme,
    child: BrandThemeDefaults(
      child: Padding(
        padding: EdgeInsets.all(theme.spacing.insetMd),
        child: GoldenTestGroup(columns: columns, children: children),
      ),
    ),
  );
}

/// Pads a scenario's widget so a focus ring is not clipped.
Widget ringRoom(Widget child) => Padding(
  padding: EdgeInsets.all(BrandThemeData.light.spacing.insetSm),
  child: child,
);

/// A states controller preset to [states], for forcing visuals in goldens.
WidgetStatesController forced(Set<WidgetState> states) =>
    WidgetStatesController(states);

/// The interaction states shown in every golden matrix.
const goldenStates = <String, Set<WidgetState>>{
  'enabled': {},
  'hovered': {WidgetState.hovered},
  'focused': {WidgetState.focused},
  'pressed': {WidgetState.pressed},
  'disabled': {},
};

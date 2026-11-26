import 'package:{{package}}/{{package}}.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/helpers.dart';

void main() {
  group('BrandInteractive', () {
    late WidgetStatesController states;
    late int taps;

    setUp(() {
      states = WidgetStatesController();
      taps = 0;
    });

    Widget subject({bool enabled = true, bool? selected}) => BrandInteractive(
      onPressed: enabled ? () => taps++ : null,
      statesController: states,
      selected: selected,
      builder: (context, s) => const SizedBox.square(
        dimension: kBrandMinTapTarget,
        child: Text('tap'),
      ),
    );

    testWidgets('tap activates and tracks pressed', (tester) async {
      await pumpBrand(tester, subject());
      final gesture = await tester.startGesture(
        tester.getCenter(find.text('tap')),
      );
      await tester.pump();
      expect(states.value, contains(WidgetState.pressed));
      await gesture.up();
      await tester.pump();
      expect(states.value, isNot(contains(WidgetState.pressed)));
      expect(taps, 1);
    });

    testWidgets('cancelled press clears pressed', (tester) async {
      await pumpBrand(tester, subject());
      final gesture = await tester.startGesture(
        tester.getCenter(find.text('tap')),
      );
      await tester.pump();
      await gesture.moveBy(const Offset(0, 500));
      await gesture.cancel();
      await tester.pump();
      expect(states.value, isNot(contains(WidgetState.pressed)));
      expect(taps, 0);
    });

    testWidgets('mouse hover sets hovered', (tester) async {
      await pumpBrand(tester, subject());
      final mouse = await tester.createGesture(kind: PointerDeviceKind.mouse);
      addTearDown(mouse.removePointer);
      await mouse.addPointer(location: Offset.zero);
      await mouse.moveTo(tester.getCenter(find.text('tap')));
      await tester.pump();
      expect(states.value, contains(WidgetState.hovered));
      await mouse.moveTo(Offset.zero);
      await tester.pump();
      expect(states.value, isNot(contains(WidgetState.hovered)));
    });

    testWidgets('keyboard focus shows focused and Enter activates', (
      tester,
    ) async {
      await pumpBrand(tester, subject());
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      expect(states.value, contains(WidgetState.focused));
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await tester.pump();
      expect(taps, 1);
    });

    testWidgets('disabled ignores taps and reports disabled', (tester) async {
      await pumpBrand(tester, subject(enabled: false));
      await tester.tap(find.text('tap'));
      expect(taps, 0);
      expect(states.value, contains(WidgetState.disabled));
      final semantics = tester.getSemantics(find.text('tap'));
      expect(
        semantics,
        matchesSemantics(isButton: true, hasEnabledState: true, label: 'tap'),
      );
    });

    testWidgets('enabled exposes button semantics with a tap action', (
      tester,
    ) async {
      await pumpBrand(tester, subject(selected: true));
      expect(states.value, contains(WidgetState.selected));
      expect(
        tester.getSemantics(find.text('tap')),
        matchesSemantics(
          isButton: true,
          hasEnabledState: true,
          isEnabled: true,
          hasSelectedState: true,
          isSelected: true,
          isFocusable: true,
          hasTapAction: true,
          hasFocusAction: true,
          label: 'tap',
        ),
      );
    });

    testWidgets('disabling while pressed clears pressed', (tester) async {
      await pumpBrand(tester, subject());
      await tester.startGesture(tester.getCenter(find.text('tap')));
      await tester.pump();
      await pumpBrand(tester, subject(enabled: false));
      expect(states.value, isNot(contains(WidgetState.pressed)));
      expect(states.value, contains(WidgetState.disabled));
    });

    testWidgets('a rebuild to disabled stops focus in the same frame', (
      tester,
    ) async {
      // Regression: the detector's own focus semantics lag a frame behind
      // `enabled`, so a control disabled by a rebuild stayed focusable.
      await pumpBrand(tester, subject());
      await tester.sendKeyEvent(LogicalKeyboardKey.tab);
      await tester.pump();
      expect(
        tester.getSemantics(find.text('tap')),
        isSemantics(isFocusable: true, isFocused: true),
      );
      for (var round = 0; round < 2; round++) {
        await pumpBrand(tester, subject(enabled: false));
        expect(
          tester.getSemantics(find.text('tap')),
          matchesSemantics(isButton: true, hasEnabledState: true, label: 'tap'),
        );
        expect(states.value, isNot(contains(WidgetState.focused)));
        await tester.sendKeyEvent(LogicalKeyboardKey.tab);
        await tester.pump();
        expect(states.value, isNot(contains(WidgetState.focused)));
        await pumpBrand(tester, subject());
        expect(
          tester.getSemantics(find.text('tap')),
          isSemantics(isFocusable: true, hasFocusAction: true),
        );
      }
    });

    testWidgets('the semantics focus action focuses the control', (
      tester,
    ) async {
      final node = FocusNode();
      addTearDown(node.dispose);
      await pumpBrand(
        tester,
        BrandInteractive(
          onPressed: () {},
          focusNode: node,
          builder: (context, s) => const SizedBox.square(
            dimension: kBrandMinTapTarget,
            child: Text('tap'),
          ),
        ),
      );
      tester.semantics.performAction(
        find.semantics.byLabel('tap'),
        SemanticsAction.focus,
      );
      await tester.pump();
      expect(node.hasFocus, isTrue);
      expect(
        tester.getSemantics(find.text('tap')),
        isSemantics(isFocused: true),
      );
    });

    testWidgets('creates and swaps its own controller', (tester) async {
      Set<WidgetState>? seen;
      Widget build(WidgetStatesController? c) => BrandInteractive(
        onPressed: () {},
        statesController: c,
        builder: (context, s) {
          seen = s;
          return const SizedBox.square(dimension: kBrandMinTapTarget);
        },
      );
      await pumpBrand(tester, build(null));
      expect(seen, isEmpty);
      await pumpBrand(tester, build(forced({WidgetState.hovered})));
      expect(seen, contains(WidgetState.hovered));
    });
  });

  group('state layer', () {
    const layers = BrandStateLayers.light;

    test('opacityFor picks pressed over focused over hovered', () {
      expect(layers.opacityFor({}), 0);
      expect(layers.opacityFor({WidgetState.hovered}), layers.hover);
      expect(
        layers.opacityFor({WidgetState.hovered, WidgetState.focused}),
        layers.focus,
      );
      expect(
        layers.opacityFor({WidgetState.focused, WidgetState.pressed}),
        layers.pressed,
      );
      expect(layers.opacityFor({WidgetState.disabled, WidgetState.pressed}), 0);
    });

    testWidgets('StateLayer paints the content color at the opacity', (
      tester,
    ) async {
      const color = Color(0xFF000000);
      await pumpBrand(
        tester,
        const StateLayer(
          states: {WidgetState.pressed},
          color: color,
          borderRadius: BorderRadius.zero,
          child: SizedBox.square(dimension: kBrandMinTapTarget),
        ),
      );
      final container = tester.widget<Container>(
        find.descendant(
          of: find.byType(StateLayer),
          matching: find.byType(Container),
        ),
      );
      final decoration = container.foregroundDecoration! as BoxDecoration;
      expect(decoration.color, color.withValues(alpha: layers.pressed));
    });

    test('dimIfDisabled scales alpha only when disabled', () {
      const color = Color(0xFF336699);
      expect(layers.dimIfDisabled(color, {WidgetState.hovered}), color);
      expect(
        layers.dimIfDisabled(color, {WidgetState.disabled}).a,
        closeTo(layers.disabled, 0.001),
      );
    });
  });

  group('FocusRing', () {
    testWidgets('paints only when visible', (tester) async {
      Finder painter() => find.descendant(
        of: find.byType(FocusRing),
        matching: find.byWidgetPredicate(
          (w) => w is CustomPaint && w.foregroundPainter != null,
        ),
      );
      await pumpBrand(
        tester,
        const FocusRing(
          visible: false,
          borderRadius: BorderRadius.zero,
          child: SizedBox.square(dimension: kBrandMinTapTarget),
        ),
      );
      expect(painter(), findsNothing);
      await pumpBrand(
        tester,
        const FocusRing(
          visible: true,
          borderRadius: BorderRadius.zero,
          child: SizedBox.square(dimension: kBrandMinTapTarget),
        ),
      );
      expect(painter(), findsOneWidget);
      final paint = tester.widget<CustomPaint>(painter()).foregroundPainter!;
      expect(paint.shouldRepaint(paint), isFalse);
    });
  });

  group('tap target and icons', () {
    testWidgets('BrandTapTarget pads small children to 48', (tester) async {
      await pumpBrand(
        tester,
        const BrandTapTarget(child: SizedBox.square(dimension: 10)),
      );
      expect(
        tester.getSize(find.byType(BrandTapTarget)),
        const Size.square(kBrandMinTapTarget),
      );
    });

    test('iconSizeFor is font size times line height', () {
      expect(iconSizeFor(const TextStyle(fontSize: 10, height: 1.5)), 15);
      expect(iconSizeFor(const TextStyle(fontSize: 10)), 10);
      expect(iconSizeFor(const TextStyle()), 0);
    });

    testWidgets('BrandIcon takes the ambient icon theme', (tester) async {
      await pumpBrand(
        tester,
        const BrandIcon(IconData(0xe000), semanticLabel: 'star'),
      );
      final icon = tester.widget<Icon>(find.byType(Icon));
      expect(icon.semanticLabel, 'star');
      expect(
        tester.getSize(find.byType(Icon)).width,
        iconSizeFor(BrandThemeData.light.typography.bodyMd),
      );
    });
  });
}

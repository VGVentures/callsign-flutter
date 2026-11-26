import 'package:fernhill_ui/fernhill_ui.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/helpers.dart';

void main() {
  group('FernhillTextField', () {
    Widget field({
      TextEditingController? controller,
      String? errorText,
      String? helperText,
      bool enabled = true,
      ValueChanged<String>? onChanged,
      WidgetStatesController? states,
      int? maxLength,
      bool obscureText = false,
    }) => SizedBox(
      width: 320,
      child: FernhillTextField(
        controller: controller,
        label: 'Name',
        placeholder: 'Your name',
        helperText: helperText,
        errorText: errorText,
        enabled: enabled,
        onChanged: onChanged,
        statesController: states,
        maxLength: maxLength,
        obscureText: obscureText,
      ),
    );

    BoxDecoration boxOf(WidgetTester tester) =>
        tester
                .widget<DecoratedBox>(
                  find
                      .descendant(
                        of: find.byType(FernhillTextField),
                        matching: find.byType(DecoratedBox),
                      )
                      .last,
                )
                .decoration
            as BoxDecoration;

    testWidgets('typing updates the text and hides the placeholder', (
      tester,
    ) async {
      final changes = <String>[];
      await pumpBrand(tester, field(onChanged: changes.add));
      expect(find.text('Your name'), findsOneWidget);
      await tester.enterText(find.byType(EditableText), 'Ada');
      await tester.pump();
      expect(changes, ['Ada']);
      expect(find.text('Your name'), findsNothing);
    });

    testWidgets('tap focuses and turns the border primary', (tester) async {
      final states = WidgetStatesController();
      await pumpBrand(tester, field(states: states));
      const theme = BrandThemeData.light;
      expect((boxOf(tester).border! as Border).top.color, theme.colors.outline);
      await tester.tap(find.byType(EditableText));
      await tester.pump();
      expect(states.value, contains(WidgetState.focused));
      final border = (boxOf(tester).border! as Border).top;
      expect(border.color, theme.colors.primary);
      expect(border.width, theme.borderWidths.focusRing);
    });

    testWidgets('hover sets hovered', (tester) async {
      final states = WidgetStatesController();
      await pumpBrand(tester, field(states: states));
      final mouse = await tester.createGesture(kind: PointerDeviceKind.mouse);
      addTearDown(mouse.removePointer);
      await mouse.addPointer(location: Offset.zero);
      await mouse.moveTo(tester.getCenter(find.byType(EditableText)));
      await tester.pump();
      expect(states.value, contains(WidgetState.hovered));
      await mouse.moveTo(Offset.zero);
      await tester.pump();
      expect(states.value, isNot(contains(WidgetState.hovered)));
    });

    testWidgets('error text replaces helper text and colors the field', (
      tester,
    ) async {
      final c = BrandThemeData.light.colors;
      await pumpBrand(tester, field(helperText: 'As on your card'));
      expect(find.text('As on your card'), findsOneWidget);
      await pumpBrand(
        tester,
        field(helperText: 'As on your card', errorText: 'Required'),
      );
      expect(find.text('As on your card'), findsNothing);
      expect(tester.widget<Text>(find.text('Required')).style!.color, c.error);
      expect(tester.widget<Text>(find.text('Name')).style!.color, c.error);
      expect((boxOf(tester).border! as Border).top.color, c.error);
    });

    testWidgets('disabled is dimmed and read-only', (tester) async {
      await pumpBrand(tester, field(enabled: false));
      const theme = BrandThemeData.light;
      expect(
        tester.widget<Text>(find.text('Name')).style!.color!.a,
        closeTo(theme.stateLayers.disabled, 0.001),
      );
      expect(
        tester.widget<EditableText>(find.byType(EditableText)).readOnly,
        isTrue,
      );
    });

    testWidgets('input text takes its color, dimmed when disabled', (
      tester,
    ) async {
      // CI goldens draw EditableText text as black blocks whatever its
      // color, so the input color is checked here (D40).
      for (final MapEntry(key: name, value: theme) in themes.entries) {
        Color inputColor() =>
            tester.widget<EditableText>(find.byType(EditableText)).style.color!;
        await pumpBrand(tester, field(), theme: theme);
        await tester.pumpAndSettle(); // the theme change animates
        expect(inputColor(), theme.colors.onSurface, reason: name);
        await pumpBrand(tester, field(enabled: false), theme: theme);
        await tester.pumpAndSettle();
        expect(
          inputColor(),
          theme.stateLayers.dimIfDisabled(theme.colors.onSurface, {
            WidgetState.disabled,
          }),
          reason: name,
        );
      }
    });

    testWidgets('maxLength limits input; obscureText hides it', (tester) async {
      final controller = TextEditingController();
      addTearDown(controller.dispose);
      await pumpBrand(
        tester,
        field(controller: controller, maxLength: 3, obscureText: true),
      );
      await tester.enterText(find.byType(EditableText), 'abcdef');
      expect(controller.text, 'abc');
      expect(
        tester.widget<EditableText>(find.byType(EditableText)).obscureText,
        isTrue,
      );
    });

    testWidgets('swapping controllers keeps listening', (tester) async {
      final a = TextEditingController();
      final b = TextEditingController(text: 'Bea');
      addTearDown(a.dispose);
      addTearDown(b.dispose);
      await pumpBrand(tester, field(controller: a));
      await pumpBrand(tester, field(controller: b));
      expect(find.text('Your name'), findsNothing);
      b.clear();
      await tester.pump();
      expect(find.text('Your name'), findsOneWidget);
    });

    testWidgets('prefix and suffix take the muted icon color', (tester) async {
      await pumpBrand(
        tester,
        const SizedBox(
          width: 320,
          child: FernhillTextField(
            prefix: BrandIcon(IconData(0xe000)),
            suffix: BrandIcon(IconData(0xe001)),
          ),
        ),
      );
      expect(find.byType(Icon), findsNWidgets(2));
      expect(
        IconTheme.of(tester.element(find.byType(Icon).first)).color,
        BrandThemeData.light.colors.onSurfaceMuted,
      );
    });

    testWidgets('swapping focus nodes moves the focus listener', (
      tester,
    ) async {
      final a = FocusNode();
      final b = FocusNode();
      addTearDown(a.dispose);
      addTearDown(b.dispose);
      final states = WidgetStatesController();
      Widget build(FocusNode node) => SizedBox(
        width: 320,
        child: FernhillTextField(focusNode: node, statesController: states),
      );
      await pumpBrand(tester, build(a));
      await pumpBrand(tester, build(b));
      b.requestFocus();
      await tester.pump();
      expect(states.value, contains(WidgetState.focused));
    });

    testWidgets('the semantics tap action focuses the field', (tester) async {
      final handle = tester.ensureSemantics();
      final states = WidgetStatesController();
      await pumpBrand(tester, field(states: states));
      tester.semantics.tap(find.semantics.byLabel('Name'));
      await tester.pump();
      expect(states.value, contains(WidgetState.focused));
      handle.dispose();
    });

    testWidgets('long press selects a word and shows the brand menu', (
      tester,
    ) async {
      final controller = TextEditingController(text: 'oat milk');
      addTearDown(controller.dispose);
      await pumpBrand(tester, field(controller: controller));
      // On the first word, not the empty space after the text.
      await tester.longPressAt(
        tester.getTopLeft(find.byType(EditableText)) + const Offset(8, 8),
      );
      await tester.pumpAndSettle();
      expect(find.byType(BrandTextSelectionToolbar), findsOneWidget);
      expect(find.text('Copy'), findsOneWidget);
      expect(controller.selection.isCollapsed, isFalse);
    });

    testWidgets('semantics: a text field labelled by its label', (
      tester,
    ) async {
      await pumpBrand(tester, field());
      expect(
        tester.getSemantics(find.byType(EditableText)),
        matchesSemantics(
          label: 'Name',
          hint: 'Your name',
          isTextField: true,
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
        await pumpBrand(
          tester,
          field(helperText: 'As on your card'),
          theme: theme,
        );
        await expectLater(tester, meetsGuideline(textContrastGuideline));
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
        await pumpBrand(tester, field(errorText: 'Required'), theme: theme);
        await expectLater(tester, meetsGuideline(textContrastGuideline));
      }
      handle.dispose();
    });
  });
}

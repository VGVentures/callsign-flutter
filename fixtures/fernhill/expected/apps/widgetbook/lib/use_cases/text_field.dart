import 'package:fernhill_ui/fernhill_ui.dart';
import 'package:flutter/widgets.dart';
import 'package:widgetbook/widgetbook.dart';

/// FernhillTextField use-cases.
final textFieldComponent = WidgetbookComponent(
  name: 'FernhillTextField',
  useCases: [
    WidgetbookUseCase(name: 'Playground', builder: _playground),
    WidgetbookUseCase(name: 'States', builder: _states),
  ],
);

Widget _playground(BuildContext context) {
  final error = context.knobs.stringOrNull(label: 'Error text');
  return ConstrainedBox(
    constraints: const BoxConstraints(maxWidth: 360),
    child: FernhillTextField(
      label: context.knobs.string(label: 'Label', initialValue: 'Name'),
      placeholder: context.knobs.string(
        label: 'Placeholder',
        initialValue: 'Your name',
      ),
      helperText: context.knobs.stringOrNull(
        label: 'Helper text',
        initialValue: 'As on your card',
      ),
      errorText: error == null || error.isEmpty ? null : error,
      enabled: context.knobs.boolean(label: 'Enabled', initialValue: true),
      obscureText: context.knobs.boolean(label: 'Obscure'),
    ),
  );
}

Widget _states(BuildContext context) {
  final theme = BrandTheme.of(context);
  Widget field(String label, {Set<WidgetState> forced = const {}}) =>
      FernhillTextField(
        label: label,
        placeholder: 'Your name',
        helperText: 'As on your card',
        errorText: label == 'Error' ? 'Required' : null,
        enabled: label != 'Disabled',
        statesController: WidgetStatesController(forced),
      );
  return ConstrainedBox(
    constraints: const BoxConstraints(maxWidth: 360),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      spacing: theme.spacing.insetMd,
      children: [
        field('Enabled'),
        field('Hovered', forced: {WidgetState.hovered}),
        field('Focused', forced: {WidgetState.focused}),
        field('Error'),
        field('Disabled'),
      ],
    ),
  );
}

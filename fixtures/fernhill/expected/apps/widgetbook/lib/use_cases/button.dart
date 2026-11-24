import 'package:fernhill_ui/fernhill_ui.dart';
import 'package:flutter/widgets.dart';
import 'package:widgetbook/widgetbook.dart';

/// FernhillButton use-cases.
final buttonComponent = WidgetbookComponent(
  name: 'FernhillButton',
  useCases: [
    WidgetbookUseCase(name: 'Playground', builder: _playground),
    WidgetbookUseCase(name: 'Variants', builder: _variants),
    WidgetbookUseCase(name: 'States', builder: _states),
  ],
);

Widget _playground(BuildContext context) {
  final enabled = context.knobs.boolean(label: 'Enabled', initialValue: true);
  return FernhillButton(
    label: context.knobs.string(label: 'Label', initialValue: 'Order now'),
    variant: context.knobs.object.dropdown(
      label: 'Variant',
      options: FernhillButtonVariant.values,
      labelBuilder: (v) => v.name,
    ),
    size: context.knobs.object.dropdown(
      label: 'Size',
      options: FernhillButtonSize.values.reversed.toList(),
      labelBuilder: (v) => v.name,
    ),
    expand: context.knobs.boolean(label: 'Expand'),
    onPressed: enabled ? () {} : null,
  );
}

Widget _variants(BuildContext context) {
  final theme = BrandTheme.of(context);
  return Wrap(
    spacing: theme.spacing.gapMd,
    runSpacing: theme.spacing.gapMd,
    children: [
      for (final variant in FernhillButtonVariant.values)
        FernhillButton(label: variant.name, variant: variant, onPressed: () {}),
    ],
  );
}

Widget _states(BuildContext context) {
  final theme = BrandTheme.of(context);
  const states = <String, Set<WidgetState>>{
    'Enabled': {},
    'Hovered': {WidgetState.hovered},
    'Focused': {WidgetState.focused},
    'Pressed': {WidgetState.pressed},
  };
  final variant = context.knobs.object.dropdown(
    label: 'Variant',
    options: FernhillButtonVariant.values,
    labelBuilder: (v) => v.name,
  );
  return Wrap(
    spacing: theme.spacing.gapMd,
    runSpacing: theme.spacing.gapMd,
    children: [
      for (final MapEntry(key: name, value: forced) in states.entries)
        FernhillButton(
          label: name,
          variant: variant,
          statesController: WidgetStatesController(forced),
          onPressed: () {},
        ),
      FernhillButton(label: 'Disabled', variant: variant, onPressed: null),
    ],
  );
}

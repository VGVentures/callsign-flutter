import 'package:fernhill_ui/fernhill_ui.dart';
import 'package:flutter/widgets.dart';
import 'package:widgetbook/widgetbook.dart';

/// FernhillCard use-cases.
final cardComponent = WidgetbookComponent(
  name: 'FernhillCard',
  useCases: [
    WidgetbookUseCase(name: 'Playground', builder: _playground),
    WidgetbookUseCase(name: 'Variants', builder: _variants),
  ],
);

Widget _content(BuildContext context) {
  final type = BrandTheme.of(context).typography;
  return Column(
    mainAxisSize: MainAxisSize.min,
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text('Oat latte', style: type.titleMd),
      Text('Espresso, steamed oat milk', style: type.bodySm),
    ],
  );
}

Widget _playground(BuildContext context) {
  final tappable = context.knobs.boolean(label: 'Tappable');
  return SizedBox(
    width: 280,
    child: FernhillCard(
      variant: context.knobs.object.dropdown(
        label: 'Variant',
        options: FernhillCardVariant.values,
        labelBuilder: (v) => v.name,
      ),
      onTap: tappable ? () {} : null,
      semanticLabel: 'Oat latte',
      child: _content(context),
    ),
  );
}

Widget _variants(BuildContext context) {
  final theme = BrandTheme.of(context);
  return Wrap(
    spacing: theme.spacing.insetMd,
    runSpacing: theme.spacing.insetMd,
    children: [
      for (final variant in FernhillCardVariant.values)
        SizedBox(
          width: 220,
          child: FernhillCard(variant: variant, child: _content(context)),
        ),
    ],
  );
}

import 'package:fernhill_ui/fernhill_ui.dart';
import 'package:flutter/widgets.dart';
import 'package:widgetbook/widgetbook.dart';

/// Token reference pages: color roles and type roles.
final tokenComponents = <WidgetbookComponent>[
  WidgetbookComponent(
    name: 'Colors',
    useCases: [WidgetbookUseCase(name: 'Roles', builder: _colors)],
  ),
  WidgetbookComponent(
    name: 'Typography',
    useCases: [WidgetbookUseCase(name: 'Roles', builder: _type)],
  ),
];

Widget _colors(BuildContext context) {
  final theme = BrandTheme.of(context);
  final c = theme.colors;
  final roles = <String, (Color, Color)>{
    'surface / on-surface': (c.surface, c.onSurface),
    'surface-container': (c.surfaceContainer, c.onSurface),
    'surface-container-high': (c.surfaceContainerHigh, c.onSurface),
    'primary / on-primary': (c.primary, c.onPrimary),
    'secondary / on-secondary': (c.secondary, c.onSecondary),
    'error / on-error': (c.error, c.onError),
    'success / on-success': (c.success, c.onSuccess),
    'warning / on-warning': (c.warning, c.onWarning),
    'info / on-info': (c.info, c.onInfo),
  };
  return SingleChildScrollView(
    child: Wrap(
      spacing: theme.spacing.gapMd,
      runSpacing: theme.spacing.gapMd,
      children: [
        for (final MapEntry(key: name, value: (bg, fg)) in roles.entries)
          Container(
            width: 200,
            padding: EdgeInsets.all(theme.spacing.insetMd),
            decoration: BoxDecoration(
              color: bg,
              borderRadius: BorderRadius.circular(theme.radii.control),
              border: Border.all(
                color: c.outlineMuted,
                width: theme.borderWidths.control,
              ),
            ),
            child: Text(
              name,
              style: theme.typography.labelMd.copyWith(color: fg),
            ),
          ),
      ],
    ),
  );
}

Widget _type(BuildContext context) {
  final theme = BrandTheme.of(context);
  final roles = theme.typography.roles;
  return SingleChildScrollView(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: theme.spacing.gapSm,
      children: [
        for (final MapEntry(key: name, value: style) in roles.entries)
          Text('$name  The quick brown fox', style: style),
      ],
    ),
  );
}

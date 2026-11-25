> **Load when:** adding a widget to the Widgetbook catalog (`apps/widgetbook`).

The catalog shell (`lib/widgetbook.dart`, `lib/main.dart`, `lib/use_cases/tokens.dart`, its test) is template: don't edit it. It lists `atomComponents` and `moleculeComponents` from `lib/use_cases/use_cases.dart` (authored), and the theme (light/dark), text-scale and alignment addons already wrap every use-case.

## One file per component: `lib/use_cases/<id with _>.dart`
```dart
/// <Class> use-cases.
final <camelId>Component = WidgetbookComponent(
  name: '<Class>',
  useCases: [
    WidgetbookUseCase(name: 'Playground', builder: _playground),
    WidgetbookUseCase(name: 'Variants', builder: _variants), // when there are variants
    WidgetbookUseCase(name: 'States', builder: _states),     // when there are states
  ],
);
```
- **Playground:** a knob per constructor parameter a designer would change: `context.knobs.string` for text, `.boolean` for flags (an `Enabled` knob that nulls the callback), `.object.dropdown` over `<Class>Variant.values` / `<Class>Size.values` with `labelBuilder: (v) => v.name`.
- **Variants:** every variant side by side in a `Wrap` spaced with `BrandTheme.of(context).spacing.gapMd`.
- **States:** each state forced with `WidgetStatesController({...})`, plus a disabled one; a variant dropdown knob.
- Then add `<camelId>Component` to `atomComponents` or `moleculeComponents` in `use_cases.dart`, in spec order, and its import (sorted).

The app may use Material (Widgetbook's chrome does); the use-cases themselves use only the package and `widgets.dart`. `flutter test` in `apps/widgetbook` must pass. It checks the catalog tree and that every component has a use-case, but it does not render each use-case, so keep builders simple: no async work, no controllers created without disposal.

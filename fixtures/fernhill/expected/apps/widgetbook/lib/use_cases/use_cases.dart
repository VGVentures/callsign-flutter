import 'package:fernhill_widgetbook/use_cases/button.dart';
import 'package:fernhill_widgetbook/use_cases/card.dart';
import 'package:fernhill_widgetbook/use_cases/text_field.dart';
import 'package:widgetbook/widgetbook.dart';

// AUTHORED. The scaffold writes this file once; component builders add each
// widget's WidgetbookComponent to its layer. The template catalog
// (widgetbook.dart) and its test read these lists.

/// Atoms, in catalog order.
final atomComponents = <WidgetbookComponent>[
  buttonComponent,
  textFieldComponent,
];

/// Molecules, in catalog order.
final moleculeComponents = <WidgetbookComponent>[cardComponent];

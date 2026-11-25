import 'dart:async';

import 'package:alchemist/alchemist.dart';
import 'package:fernhill_ui/fernhill_ui.dart';
import 'package:flutter/widgets.dart';

import '../../helpers/helpers.dart';

void main() {
  const fieldStates = <String, Set<WidgetState>>{
    'enabled': {},
    'hovered': {WidgetState.hovered},
    'focused': {WidgetState.focused},
    'error': {},
    'disabled': {},
  };

  Widget field(String state, {String? text}) => SizedBox(
    width: 240,
    child: FernhillTextField(
      controller: TextEditingController(text: text),
      label: 'Name',
      placeholder: 'Your name',
      helperText: 'As on your card',
      errorText: state == 'error' ? 'Required' : null,
      enabled: state != 'disabled',
      statesController: forced(fieldStates[state]!),
    ),
  );

  for (final MapEntry(key: themeName, value: theme) in themes.entries) {
    unawaited(
      goldenTest(
        'FernhillTextField states ($themeName)',
        fileName: 'fernhill_text_field_states_$themeName',
        builder: () => brandGoldenGroup(
          theme: theme,
          columns: fieldStates.length,
          children: [
            for (final text in [null, 'Ada Roaster'])
              for (final state in fieldStates.keys)
                GoldenTestScenario(
                  name: '$state · ${text == null ? 'empty' : 'filled'}',
                  child: field(state, text: text),
                ),
          ],
        ),
      ),
    );
  }

  unawaited(
    goldenTest(
      'FernhillTextField text scale 2.0',
      fileName: 'fernhill_text_field_x2.0',
      textScaleFactor: 2,
      builder: () => brandGoldenGroup(
        theme: BrandThemeData.light,
        children: [
          GoldenTestScenario(name: 'enabled', child: field('enabled')),
          GoldenTestScenario(name: 'error', child: field('error')),
        ],
      ),
    ),
  );
}

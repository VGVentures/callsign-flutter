import 'dart:async';

import 'package:alchemist/alchemist.dart';
import 'package:fernhill_ui/fernhill_ui.dart';
import 'package:flutter/widgets.dart';

import '../../helpers/helpers.dart';

void main() {
  const cardStates = <String, Set<WidgetState>>{
    'static': {},
    'hovered': {WidgetState.hovered},
    'focused': {WidgetState.focused},
    'pressed': {WidgetState.pressed},
  };

  Widget card(FernhillCardVariant variant, String state) => SizedBox(
    width: 200,
    child: FernhillCard(
      variant: variant,
      onTap: state == 'static' ? null : () {},
      semanticLabel: 'Oat latte',
      statesController: forced(cardStates[state]!),
      child: const Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [Text('Oat latte'), Text('Espresso, oat milk')],
      ),
    ),
  );

  for (final MapEntry(key: themeName, value: theme) in themes.entries) {
    unawaited(
      goldenTest(
        'FernhillCard variants × states ($themeName)',
        fileName: 'fernhill_card_states_$themeName',
        builder: () => brandGoldenGroup(
          theme: theme,
          columns: cardStates.length,
          children: [
            for (final variant in FernhillCardVariant.values)
              for (final state in cardStates.keys)
                GoldenTestScenario(
                  name: '${variant.name} · $state',
                  child: ringRoom(card(variant, state)),
                ),
          ],
        ),
      ),
    );
  }

  unawaited(
    goldenTest(
      'FernhillCard text scale 2.0',
      fileName: 'fernhill_card_x2.0',
      textScaleFactor: 2,
      builder: () => brandGoldenGroup(
        theme: BrandThemeData.light,
        children: [
          GoldenTestScenario(
            name: 'elevated',
            child: card(FernhillCardVariant.elevated, 'static'),
          ),
        ],
      ),
    ),
  );
}

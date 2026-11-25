import 'dart:async';

import 'package:alchemist/alchemist.dart';
import 'package:fernhill_ui/fernhill_ui.dart';
import 'package:flutter/widgets.dart';

import '../../helpers/helpers.dart';

void main() {
  for (final MapEntry(key: themeName, value: theme) in themes.entries) {
    unawaited(
      goldenTest(
        'FernhillButton variants × states ($themeName)',
        fileName: 'fernhill_button_states_$themeName',
        builder: () => brandGoldenGroup(
          theme: theme,
          columns: goldenStates.length,
          children: [
            for (final variant in FernhillButtonVariant.values)
              for (final MapEntry(key: state, value: forcedStates)
                  in goldenStates.entries)
                GoldenTestScenario(
                  name: '${variant.name} · $state',
                  child: ringRoom(
                    FernhillButton(
                      label: 'Order',
                      variant: variant,
                      statesController: forced(forcedStates),
                      onPressed: state == 'disabled' ? null : () {},
                    ),
                  ),
                ),
          ],
        ),
      ),
    );
  }

  for (final scale in [1.0, 2.0]) {
    unawaited(
      goldenTest(
        'FernhillButton sizes and icons (text scale $scale)',
        fileName: 'fernhill_button_sizes_x$scale',
        textScaleFactor: scale,
        builder: () => brandGoldenGroup(
          theme: BrandThemeData.light,
          columns: 2,
          children: [
            for (final size in FernhillButtonSize.values) ...[
              GoldenTestScenario(
                name: '${size.name} · label',
                child: ringRoom(
                  FernhillButton(label: 'Order', size: size, onPressed: () {}),
                ),
              ),
              GoldenTestScenario(
                name: '${size.name} · icons',
                child: ringRoom(
                  FernhillButton(
                    label: 'Order',
                    size: size,
                    leading: const BrandIcon(IconData(0xe000)),
                    trailing: const BrandIcon(IconData(0xe001)),
                    onPressed: () {},
                  ),
                ),
              ),
            ],
            GoldenTestScenario(
              name: 'expand',
              child: SizedBox(
                width: 240,
                child: FernhillButton(
                  label: 'Order',
                  expand: true,
                  onPressed: () {},
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

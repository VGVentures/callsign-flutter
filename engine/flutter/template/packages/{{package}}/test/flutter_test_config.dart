import 'package:alchemist/alchemist.dart';

/// Only CI goldens (Ahem text, no platform fonts) are committed, so they
/// match on every machine. Platform goldens are for local visual review.
Future<void> testExecutable(Future<void> Function() testMain) {
  return AlchemistConfig.runWithConfig(
    config: const AlchemistConfig(
      platformGoldensConfig: PlatformGoldensConfig(enabled: false),
    ),
    run: testMain,
  );
}

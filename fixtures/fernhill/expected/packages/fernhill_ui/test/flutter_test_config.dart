import 'package:alchemist/alchemist.dart';

/// `--dart-define=CALLSIGN_PLATFORM_GOLDENS=true` renders platform goldens
/// (real text rendering and input colors) for the visual review instead.
const _platformGoldens = bool.fromEnvironment('CALLSIGN_PLATFORM_GOLDENS');

/// Only CI goldens (Ahem text, no platform fonts) are committed, so they
/// match on every machine. Platform goldens are for the visual review only
/// and are git-ignored.
Future<void> testExecutable(Future<void> Function() testMain) {
  return AlchemistConfig.runWithConfig(
    config: const AlchemistConfig(
      // The analyzer reads the define's default (false), so it sees the
      // default value here; the define flips it.
      // ignore: avoid_redundant_argument_values
      ciGoldensConfig: CiGoldensConfig(enabled: !_platformGoldens),
      platformGoldensConfig: PlatformGoldensConfig(enabled: _platformGoldens),
    ),
    run: testMain,
  );
}

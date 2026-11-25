import 'package:{{package}}/src/tokens/tokens.g.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

/// Every design token a widget may read, for one brightness.
///
/// Widgets get it with `BrandTheme.of(context)` and never use literals.
/// [light] and [dark] are assembled from the generated token classes.
@immutable
class BrandThemeData with Diagnosticable {
  /// Creates a theme from token groups.
  const new({
    required this.brightness,
    required this.colors,
    required this.typography,
    required this.spacing,
    required this.radii,
    required this.borderWidths,
    required this.elevation,
    required this.stateLayers,
    required this.motion,
  });

  /// The light theme (`semantic`).
  static const BrandThemeData light = BrandThemeData(
    brightness: Brightness.light,
    colors: BrandColors.light,
    typography: BrandTypography.light,
    spacing: BrandSpacing.light,
    radii: BrandRadii.light,
    borderWidths: BrandBorderWidths.light,
    elevation: BrandElevation.light,
    stateLayers: BrandStateLayers.light,
    motion: BrandMotion.light,
  );

  /// The dark theme (`semantic` with `theme.dark.semantic` overrides).
  static const BrandThemeData dark = BrandThemeData(
    brightness: Brightness.dark,
    colors: BrandColors.dark,
    typography: BrandTypography.dark,
    spacing: BrandSpacing.dark,
    radii: BrandRadii.dark,
    borderWidths: BrandBorderWidths.dark,
    elevation: BrandElevation.dark,
    stateLayers: BrandStateLayers.dark,
    motion: BrandMotion.dark,
  );

  /// Whether this theme is light or dark.
  final Brightness brightness;

  /// Semantic color roles.
  final BrandColors colors;

  /// Type roles.
  final BrandTypography typography;

  /// Spacing scale and aliases.
  final BrandSpacing spacing;

  /// Corner radii.
  final BrandRadii radii;

  /// Border widths.
  final BrandBorderWidths borderWidths;

  /// Shadow levels.
  final BrandElevation elevation;

  /// State-layer, selection and scrim opacities.
  final BrandStateLayers stateLayers;

  /// Durations and easing curves.
  final BrandMotion motion;

  /// Returns a copy with the given groups replaced.
  BrandThemeData copyWith({
    Brightness? brightness,
    BrandColors? colors,
    BrandTypography? typography,
    BrandSpacing? spacing,
    BrandRadii? radii,
    BrandBorderWidths? borderWidths,
    BrandElevation? elevation,
    BrandStateLayers? stateLayers,
    BrandMotion? motion,
  }) {
    return BrandThemeData(
      brightness: brightness ?? this.brightness,
      colors: colors ?? this.colors,
      typography: typography ?? this.typography,
      spacing: spacing ?? this.spacing,
      radii: radii ?? this.radii,
      borderWidths: borderWidths ?? this.borderWidths,
      elevation: elevation ?? this.elevation,
      stateLayers: stateLayers ?? this.stateLayers,
      motion: motion ?? this.motion,
    );
  }

  /// Linearly interpolates between two themes.
  // A static lerp, as in the framework's own theme classes.
  // ignore: prefer_constructors_over_static_methods
  static BrandThemeData lerp(BrandThemeData a, BrandThemeData b, double t) {
    if (identical(a, b)) return a;
    return BrandThemeData(
      brightness: t < 0.5 ? a.brightness : b.brightness,
      colors: a.colors.lerp(b.colors, t),
      typography: a.typography.lerp(b.typography, t),
      spacing: a.spacing.lerp(b.spacing, t),
      radii: a.radii.lerp(b.radii, t),
      borderWidths: a.borderWidths.lerp(b.borderWidths, t),
      elevation: a.elevation.lerp(b.elevation, t),
      stateLayers: a.stateLayers.lerp(b.stateLayers, t),
      motion: a.motion.lerp(b.motion, t),
    );
  }

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is BrandThemeData &&
          other.brightness == brightness &&
          other.colors == colors &&
          other.typography == typography &&
          other.spacing == spacing &&
          other.radii == radii &&
          other.borderWidths == borderWidths &&
          other.elevation == elevation &&
          other.stateLayers == stateLayers &&
          other.motion == motion;

  @override
  int get hashCode => Object.hash(
    brightness,
    colors,
    typography,
    spacing,
    radii,
    borderWidths,
    elevation,
    stateLayers,
    motion,
  );

  @override
  void debugFillProperties(DiagnosticPropertiesBuilder properties) {
    super.debugFillProperties(properties);
    properties.add(EnumProperty<Brightness>('brightness', brightness));
  }
}

/// Interpolates between two [BrandThemeData] values.
class BrandThemeDataTween extends Tween<BrandThemeData> {
  /// Creates a tween between [begin] and [end].
  new({super.begin, super.end});

  @override
  BrandThemeData lerp(double t) => BrandThemeData.lerp(begin!, end!, t);
}

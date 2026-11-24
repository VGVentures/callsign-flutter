/// Fernhill Coffee's Material-free design system.
///
/// Wrap the app in [BrandApp], read tokens with `BrandTheme.of(context)`,
/// and build screens from the Fernhill widgets.
library;

import 'package:fernhill_ui/fernhill_ui.dart' show BrandApp;
import 'package:fernhill_ui/src/theme/brand_app.dart' show BrandApp;

export 'src/foundation/focus_ring.dart';
export 'src/foundation/icons.dart';
export 'src/foundation/interactive.dart';
export 'src/foundation/overlays.dart';
export 'src/foundation/state_layer.dart';
export 'src/foundation/tap_target.dart';
export 'src/foundation/text_selection.dart';
export 'src/theme/brand_app.dart';
export 'src/theme/brand_page_route.dart';
export 'src/theme/brand_scroll_behavior.dart';
export 'src/theme/brand_theme.dart';
export 'src/theme/brand_theme_data.dart';
export 'src/theme/brand_theme_defaults.dart';
export 'src/tokens/tokens.g.dart';
export 'src/widgets/atoms/fernhill_button.dart';
export 'src/widgets/atoms/fernhill_text_field.dart';
export 'src/widgets/molecules/fernhill_card.dart';

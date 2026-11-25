import 'package:{{package}}/src/theme/brand_page_route.dart';
import 'package:{{package}}/src/theme/brand_scroll_behavior.dart';
import 'package:{{package}}/src/theme/brand_theme.dart';
import 'package:{{package}}/src/theme/brand_theme_data.dart';
import 'package:{{package}}/src/theme/brand_theme_defaults.dart';
import 'package:{{package}}/src/tokens/tokens.g.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

/// Which theme a [BrandApp] uses.
enum BrandThemeMode {
  /// Follow the platform brightness.
  system,

  /// Always use the light theme.
  light,

  /// Always use the dark theme.
  dark,
}

/// The app shell: a [WidgetsApp] with the brand theme, page transitions,
/// scroll behavior and ambient text, icon and selection styles.
///
/// Use it in place of `MaterialApp`.
class BrandApp extends StatelessWidget {
  /// Creates an app shell.
  const new({
    super.key,
    this.navigatorKey,
    this.home,
    this.routes = const <String, WidgetBuilder>{},
    this.initialRoute,
    this.onGenerateRoute,
    this.onUnknownRoute,
    this.navigatorObservers = const <NavigatorObserver>[],
    this.builder,
    this.title = '',
    this.theme = BrandThemeData.light,
    this.darkTheme = BrandThemeData.dark,
    this.themeMode = BrandThemeMode.system,
    this.locale,
    this.localizationsDelegates,
    this.supportedLocales = const <Locale>[Locale('en', 'US')],
    this.debugShowCheckedModeBanner = true,
  });

  /// See [WidgetsApp.navigatorKey].
  final GlobalKey<NavigatorState>? navigatorKey;

  /// See [WidgetsApp.home].
  final Widget? home;

  /// See [WidgetsApp.routes].
  final Map<String, WidgetBuilder> routes;

  /// See [WidgetsApp.initialRoute].
  final String? initialRoute;

  /// See [WidgetsApp.onGenerateRoute].
  final RouteFactory? onGenerateRoute;

  /// See [WidgetsApp.onUnknownRoute].
  final RouteFactory? onUnknownRoute;

  /// See [WidgetsApp.navigatorObservers].
  final List<NavigatorObserver> navigatorObservers;

  /// Wraps the navigator, below the theme. See [WidgetsApp.builder].
  final TransitionBuilder? builder;

  /// See [WidgetsApp.title].
  final String title;

  /// The light theme.
  final BrandThemeData theme;

  /// The dark theme.
  final BrandThemeData darkTheme;

  /// Which of [theme] and [darkTheme] to use.
  ///
  /// In [BrandThemeMode.system], a brand whose tokens define no dark theme
  /// (`BrandTokens.hasDarkTheme` is false) stays on [theme].
  final BrandThemeMode themeMode;

  /// See [WidgetsApp.locale].
  final Locale? locale;

  /// See [WidgetsApp.localizationsDelegates].
  final Iterable<LocalizationsDelegate<dynamic>>? localizationsDelegates;

  /// See [WidgetsApp.supportedLocales].
  final Iterable<Locale> supportedLocales;

  /// See [WidgetsApp.debugShowCheckedModeBanner].
  final bool debugShowCheckedModeBanner;

  BrandThemeData _resolve(Brightness platform) => switch (themeMode) {
    BrandThemeMode.light => theme,
    BrandThemeMode.dark => darkTheme,
    BrandThemeMode.system =>
      platform == Brightness.dark && BrandTokens.hasDarkTheme
          ? darkTheme
          : theme,
  };

  @override
  Widget build(BuildContext context) {
    return WidgetsApp(
      navigatorKey: navigatorKey,
      home: home,
      routes: routes,
      initialRoute: initialRoute,
      onGenerateRoute: onGenerateRoute,
      onUnknownRoute: onUnknownRoute,
      navigatorObservers: navigatorObservers,
      title: title,
      color: theme.colors.primary,
      locale: locale,
      localizationsDelegates: localizationsDelegates,
      supportedLocales: supportedLocales,
      debugShowCheckedModeBanner: debugShowCheckedModeBanner,
      pageRouteBuilder: <T>(settings, builder) =>
          BrandPageRoute<T>(settings: settings, builder: builder),
      builder: (context, child) {
        final data = _resolve(MediaQuery.platformBrightnessOf(context));
        return AnimatedBrandTheme(
          data: data,
          child: ScrollConfiguration(
            behavior: const BrandScrollBehavior(),
            child: BrandThemeDefaults(
              child: builder?.call(context, child) ?? child!,
            ),
          ),
        );
      },
    );
  }

  @override
  void debugFillProperties(DiagnosticPropertiesBuilder properties) {
    super.debugFillProperties(properties);
    properties.add(EnumProperty<BrandThemeMode>('themeMode', themeMode));
  }
}

import 'dart:async';
import 'dart:collection';

import 'package:{{package}}/src/theme/brand_theme.dart';
import 'package:{{package}}/src/theme/brand_theme_data.dart';
import 'package:flutter/widgets.dart';

Color _scrim(BrandThemeData theme) =>
    theme.colors.scrim.withValues(alpha: theme.stateLayers.scrim);

/// Shows a modal dialog above the current route: a scrim of `color.scrim` at
/// `state.scrim`, fading in over `motion.overlay`.
///
/// [builder] draws the dialog itself (the dialog component); this only
/// supplies the route, barrier and transition.
Future<T?> showBrandDialog<T>({
  required BuildContext context,
  required WidgetBuilder builder,
  bool barrierDismissible = true,
  String barrierLabel = 'Dismiss',
  bool useRootNavigator = true,
}) {
  final theme = BrandTheme.of(context);
  return Navigator.of(context, rootNavigator: useRootNavigator).push<T>(
    RawDialogRoute<T>(
      barrierDismissible: barrierDismissible,
      barrierLabel: barrierLabel,
      barrierColor: _scrim(theme),
      transitionDuration: theme.motion.overlay,
      pageBuilder: (context, _, _) => SafeArea(child: builder(context)),
      transitionBuilder: (context, animation, _, child) => FadeTransition(
        opacity: CurvedAnimation(parent: animation, curve: theme.motion.easing),
        child: child,
      ),
    ),
  );
}

/// Shows [builder]'s sheet from the bottom edge. See [BrandSheetRoute].
Future<T?> showBrandSheet<T>({
  required BuildContext context,
  required WidgetBuilder builder,
  bool isDismissible = true,
  bool enableDrag = true,
  String barrierLabel = 'Dismiss',
  bool useRootNavigator = true,
}) {
  return Navigator.of(context, rootNavigator: useRootNavigator).push<T>(
    BrandSheetRoute<T>(
      builder: builder,
      theme: BrandTheme.of(context),
      isDismissible: isDismissible,
      enableDrag: enableDrag,
      barrierLabel: barrierLabel,
    ),
  );
}

/// A modal route that slides a sheet up from the bottom edge over a scrim,
/// and that the user can drag down to dismiss.
///
/// [builder] draws the sheet itself (the bottom-sheet component).
class BrandSheetRoute<T> extends PopupRoute<T> {
  /// Creates a sheet route themed by [theme].
  new({
    required this.builder,
    required this.theme,
    this.isDismissible = true,
    this.enableDrag = true,
    this.barrierLabel = 'Dismiss',
    super.settings,
  });

  /// Builds the sheet.
  final WidgetBuilder builder;

  /// The theme the route reads its scrim and motion from.
  final BrandThemeData theme;

  /// Whether tapping the scrim dismisses the sheet.
  final bool isDismissible;

  /// Whether the sheet can be dragged down to dismiss.
  final bool enableDrag;

  @override
  final String barrierLabel;

  @override
  bool get barrierDismissible => isDismissible;

  @override
  Color get barrierColor => _scrim(theme);

  @override
  Duration get transitionDuration => theme.motion.overlay;

  /// The route's animation controller, for the drag-to-dismiss gesture.
  AnimationController get sheetController => controller!;

  @override
  Widget buildPage(
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
  ) {
    return Align(
      alignment: Alignment.bottomCenter,
      child: _SheetDragArea(
        route: this,
        child: Semantics(
          scopesRoute: true,
          namesRoute: true,
          explicitChildNodes: true,
          label: settings.name,
          child: builder(context),
        ),
      ),
    );
  }

  @override
  Widget buildTransitions(
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    // Linear while dragging, so the sheet follows the finger.
    final curved = controller!.status == AnimationStatus.forward
        ? CurvedAnimation(parent: animation, curve: theme.motion.easing)
        : animation;
    return SlideTransition(
      position: Tween(
        begin: const Offset(0, 1),
        end: Offset.zero,
      ).animate(curved),
      child: child,
    );
  }
}

class _SheetDragArea extends StatefulWidget {
  const new({required this.route, required this.child});

  final BrandSheetRoute<dynamic> route;
  final Widget child;

  @override
  State<_SheetDragArea> createState() => _SheetDragAreaState();
}

class _SheetDragAreaState extends State<_SheetDragArea> {
  // Interaction thresholds, not brand values: a fling faster than this
  // (logical px/s) or a drag past half the sheet's height dismisses it.
  static const double _flingVelocity = 700;
  static const double _dismissFraction = 0.5;

  double get _height => context.size?.height ?? 1;

  AnimationController get _controller => widget.route.sheetController;

  void _onUpdate(DragUpdateDetails details) {
    _controller.value -= (details.primaryDelta ?? 0) / _height;
  }

  void _onEnd(DragEndDetails details) {
    final velocity = details.primaryVelocity ?? 0;
    final dismiss =
        velocity > _flingVelocity || _controller.value < _dismissFraction;
    if (dismiss) {
      Navigator.of(context).pop();
    } else {
      _controller.forward();
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.route.enableDrag) return widget.child;
    return GestureDetector(
      onVerticalDragUpdate: _onUpdate,
      onVerticalDragEnd: _onEnd,
      excludeFromSemantics: true,
      child: widget.child,
    );
  }
}

/// One queued toast.
class _Toast {
  new(this.builder, this.duration);
  final WidgetBuilder builder;
  final Duration duration;
}

/// Shows toasts one at a time, in order, above the app.
///
/// Put a [BrandToastHost] high in the tree (inside `BrandApp.builder`) and
/// call `BrandToastHost.of(context).show(...)`. [show]'s builder draws the
/// toast itself (the toast component).
class BrandToastController extends ChangeNotifier {
  final Queue<_Toast> _queue = Queue<_Toast>();
  _Toast? _current;
  Timer? _timer;

  /// The default time a toast stays up: an interaction default, not a brand
  /// value.
  static const Duration defaultDuration = Duration(seconds: 4);

  /// The toast on screen, or null.
  WidgetBuilder? get current => _current?.builder;

  /// How many toasts wait behind the current one.
  int get pending => _queue.length;

  /// Queues a toast.
  void show(WidgetBuilder builder, {Duration duration = defaultDuration}) {
    _queue.add(_Toast(builder, duration));
    if (_current == null) _next();
  }

  /// Hides the current toast and shows the next one.
  void dismiss() {
    _timer?.cancel();
    _current = null;
    _next();
  }

  void _next() {
    if (_queue.isEmpty) {
      notifyListeners();
      return;
    }
    _current = _queue.removeFirst();
    _timer = Timer(_current!.duration, dismiss);
    notifyListeners();
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }
}

/// Hosts a [BrandToastController]'s toasts at the bottom of the screen,
/// fading them in and out over `motion.overlay`.
///
/// Put it in `BrandApp.builder`, above the navigator, so toasts draw over
/// every route and survive navigation. (It stacks the toast over [child]
/// rather than using `OverlayPortal`, which needs an `Overlay` above it and
/// there is none at that level.)
class BrandToastHost extends StatefulWidget {
  /// Hosts toasts above [child].
  const new({required this.child, this.controller, super.key});

  /// The app below the toasts.
  final Widget child;

  /// The queue; one is created when null.
  final BrandToastController? controller;

  /// The nearest host's controller.
  static BrandToastController of(BuildContext context) {
    final scope = context
        .dependOnInheritedWidgetOfExactType<_BrandToastScope>();
    assert(scope != null, 'No BrandToastHost above this context.');
    return scope!.controller;
  }

  @override
  State<BrandToastHost> createState() => _BrandToastHostState();
}

class _BrandToastHostState extends State<BrandToastHost> {
  BrandToastController? _internal;

  BrandToastController get _controller =>
      widget.controller ?? (_internal ??= BrandToastController());

  @override
  void initState() {
    super.initState();
    _controller.addListener(_sync);
  }

  @override
  void didUpdateWidget(BrandToastHost oldWidget) {
    super.didUpdateWidget(oldWidget);
    final old = oldWidget.controller ?? _internal;
    if (old != _controller) {
      old?.removeListener(_sync);
      _controller.addListener(_sync);
    }
  }

  @override
  void dispose() {
    _controller.removeListener(_sync);
    _internal?.dispose();
    super.dispose();
  }

  void _sync() => setState(() {});

  @override
  Widget build(BuildContext context) {
    final theme = BrandTheme.of(context);
    final current = _controller.current;
    return _BrandToastScope(
      controller: _controller,
      child: Stack(
        children: [
          Positioned.fill(child: widget.child),
          Positioned.fill(
            child: SafeArea(
              child: Align(
                alignment: Alignment.bottomCenter,
                child: Padding(
                  padding: EdgeInsets.all(theme.spacing.insetMd),
                  child: AnimatedSwitcher(
                    duration: theme.motion.overlay,
                    switchInCurve: theme.motion.easing,
                    child: current == null
                        ? const SizedBox.shrink()
                        : Semantics(
                            liveRegion: true,
                            container: true,
                            child: KeyedSubtree(
                              key: ObjectKey(current),
                              child: Builder(builder: current),
                            ),
                          ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _BrandToastScope extends InheritedWidget {
  const new({required this.controller, required super.child});

  final BrandToastController controller;

  @override
  bool updateShouldNotify(_BrandToastScope old) => controller != old.controller;
}

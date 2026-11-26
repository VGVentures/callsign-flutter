import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

/// Builds a control's visuals from its current interaction states.
typedef BrandStatesWidgetBuilder = Widget Function(
  BuildContext context,
  Set<WidgetState> states,
);

/// The interaction core of every brand control, in place of Material's
/// `InkWell`.
///
/// It tracks [WidgetState.hovered], [WidgetState.focused] (keyboard focus
/// highlight only), [WidgetState.pressed] and [WidgetState.disabled] in a
/// [WidgetStatesController], activates on tap and on Enter/Space, sets the
/// click cursor, and exposes button semantics. Visuals come from [builder].
///
/// Pass a [statesController] to observe states or to force them (goldens and
/// the catalog do this).
class BrandInteractive extends StatefulWidget {
  /// Creates an interactive region.
  const new({
    required this.builder,
    this.onPressed,
    this.onLongPress,
    this.statesController,
    this.focusNode,
    this.autofocus = false,
    this.isButton = true,
    this.selected,
    this.semanticLabel,
    super.key,
  });

  /// Builds the visuals for the current states.
  final BrandStatesWidgetBuilder builder;

  /// Called on tap or keyboard activation. Null disables the control.
  final VoidCallback? onPressed;

  /// Called on long press.
  final VoidCallback? onLongPress;

  /// Holds the states; one is created when null.
  final WidgetStatesController? statesController;

  /// The focus node; one is created when null.
  final FocusNode? focusNode;

  /// Whether to take focus when first built.
  final bool autofocus;

  /// Whether screen readers announce this as a button.
  final bool isButton;

  /// Whether the control is selected, for toggles. Adds
  /// [WidgetState.selected] and the selected semantics flag.
  final bool? selected;

  /// A label for screen readers. Usually left null so the visible text is
  /// read.
  final String? semanticLabel;

  @override
  State<BrandInteractive> createState() => _BrandInteractiveState();
}

class _BrandInteractiveState extends State<BrandInteractive> {
  WidgetStatesController? _internal;
  FocusNode? _internalFocus;
  bool _hasFocus = false;

  WidgetStatesController get _states =>
      widget.statesController ?? (_internal ??= WidgetStatesController());

  FocusNode get _focusNode =>
      widget.focusNode ??
      (_internalFocus ??= FocusNode(debugLabel: 'BrandInteractive'));

  bool get _enabled => widget.onPressed != null;

  @override
  void initState() {
    super.initState();
    _syncStatic();
  }

  @override
  void didUpdateWidget(BrandInteractive oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.statesController != widget.statesController) {
      _internal?.dispose();
      _internal = null;
    }
    if (oldWidget.focusNode != widget.focusNode && widget.focusNode != null) {
      _internalFocus?.dispose();
      _internalFocus = null;
    }
    _syncStatic();
    if (!_enabled) _states.update(WidgetState.pressed, false);
  }

  void _syncStatic() {
    _states
      ..update(WidgetState.disabled, !_enabled)
      ..update(WidgetState.selected, widget.selected ?? false);
  }

  @override
  void dispose() {
    _internal?.dispose();
    _internalFocus?.dispose();
    super.dispose();
  }

  void _setPressed(bool value) {
    if (_enabled) _states.update(WidgetState.pressed, value);
  }

  void _activate() => widget.onPressed?.call();

  void _handleFocusChange(bool value) {
    if (_hasFocus != value) setState(() => _hasFocus = value);
  }

  @override
  Widget build(BuildContext context) {
    // The semantics node sits above the focus detector so the focus action
    // and flags land on the same node as the button. Focus semantics are set
    // here rather than by the detector's `Focus`, which updates them a frame
    // after `enabled` changes: a control disabled by a rebuild must stop
    // being focusable in that same frame.
    return Semantics(
      container: true,
      button: widget.isButton,
      enabled: _enabled,
      selected: widget.selected,
      label: widget.semanticLabel,
      focusable: _enabled,
      focused: _enabled ? _hasFocus : null,
      // As `Focus` does: iOS gets no focus action (flutter/flutter#150030).
      onFocus: _enabled && defaultTargetPlatform != TargetPlatform.iOS
          ? _focusNode.requestFocus
          : null,
      onTap: _enabled ? _activate : null,
      onLongPress: _enabled ? widget.onLongPress : null,
      child: FocusableActionDetector(
        enabled: _enabled,
        focusNode: _focusNode,
        includeFocusSemantics: false,
        onFocusChange: _handleFocusChange,
        autofocus: widget.autofocus,
        mouseCursor: _enabled ? SystemMouseCursors.click : MouseCursor.defer,
        actions: <Type, Action<Intent>>{
          ActivateIntent: CallbackAction<ActivateIntent>(
            onInvoke: (_) => _activate(),
          ),
        },
        onShowFocusHighlight: (v) => _states.update(WidgetState.focused, v),
        // Hover comes from the pointer directly: the detector's hover
        // highlight waits for the focus highlight mode to change, which a
        // mouse that only moves never does.
        child: MouseRegion(
          onEnter: (_) => _states.update(WidgetState.hovered, true),
          onExit: (_) => _states.update(WidgetState.hovered, false),
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            excludeFromSemantics: true,
            onTapDown: (_) => _setPressed(true),
            onTapUp: (_) => _setPressed(false),
            onTapCancel: () => _setPressed(false),
            onTap: _enabled ? _activate : null,
            onLongPress: _enabled ? widget.onLongPress : null,
            child: ValueListenableBuilder<Set<WidgetState>>(
              valueListenable: _states,
              builder: (context, states, _) => widget.builder(context, states),
            ),
          ),
        ),
      ),
    );
  }
}

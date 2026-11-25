import 'package:fernhill_ui/src/foundation/icons.dart';
import 'package:fernhill_ui/src/foundation/state_layer.dart';
import 'package:fernhill_ui/src/foundation/text_selection.dart';
import 'package:fernhill_ui/src/theme/brand_theme.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

/// A Fernhill text field: a label, the input box, and a helper or error line.
///
/// Built on [EditableText] with brand selection handles and context menu.
/// The box is `color.surface` with a `color.outline` border; focus turns the
/// border `color.primary` at `border-width.focus-ring`, and an [errorText]
/// turns it `color.error`.
class FernhillTextField extends StatefulWidget {
  /// Creates a text field.
  const new({
    this.controller,
    this.focusNode,
    this.label,
    this.placeholder,
    this.helperText,
    this.errorText,
    this.enabled = true,
    this.readOnly = false,
    this.obscureText = false,
    this.autofocus = false,
    this.keyboardType,
    this.textInputAction,
    this.textCapitalization = TextCapitalization.none,
    this.autofillHints,
    this.maxLines = 1,
    this.minLines,
    this.maxLength,
    this.onChanged,
    this.onSubmitted,
    this.onEditingComplete,
    this.prefix,
    this.suffix,
    this.statesController,
    super.key,
  });

  /// The text; one is created when null.
  final TextEditingController? controller;

  /// The focus node; one is created when null.
  final FocusNode? focusNode;

  /// The label above the box, also read by screen readers.
  final String? label;

  /// Shown in the box while it is empty.
  final String? placeholder;

  /// Help shown under the box when there is no error.
  final String? helperText;

  /// An error shown under the box. Non-null puts the field in its error
  /// state.
  final String? errorText;

  /// Whether the field accepts input.
  final bool enabled;

  /// Whether the text can be selected but not changed.
  final bool readOnly;

  /// Whether to hide the text (passwords).
  final bool obscureText;

  /// Whether to take focus when first built.
  final bool autofocus;

  /// The keyboard to show.
  final TextInputType? keyboardType;

  /// The keyboard's action button.
  final TextInputAction? textInputAction;

  /// Automatic capitalization.
  final TextCapitalization textCapitalization;

  /// Autofill hints.
  final Iterable<String>? autofillHints;

  /// The most lines to show; null grows without limit.
  final int? maxLines;

  /// The fewest lines to show.
  final int? minLines;

  /// The most characters allowed.
  final int? maxLength;

  /// Called on every edit.
  final ValueChanged<String>? onChanged;

  /// Called when the user submits.
  final ValueChanged<String>? onSubmitted;

  /// Called when editing completes.
  final VoidCallback? onEditingComplete;

  /// A widget before the text, such as an icon.
  final Widget? prefix;

  /// A widget after the text, such as a clear button.
  final Widget? suffix;

  /// Observes or forces interaction states.
  final WidgetStatesController? statesController;

  @override
  State<FernhillTextField> createState() => _FernhillTextFieldState();
}

class _FernhillTextFieldState extends State<FernhillTextField>
    implements TextSelectionGestureDetectorBuilderDelegate {
  TextEditingController? _internalController;
  FocusNode? _internalFocusNode;
  WidgetStatesController? _internalStates;
  late final TextSelectionGestureDetectorBuilder _gestures =
      TextSelectionGestureDetectorBuilder(delegate: this);

  TextEditingController get _controller =>
      widget.controller ?? (_internalController ??= TextEditingController());
  FocusNode get _focusNode =>
      widget.focusNode ?? (_internalFocusNode ??= FocusNode());
  WidgetStatesController get _states =>
      widget.statesController ?? (_internalStates ??= WidgetStatesController());

  @override
  final GlobalKey<EditableTextState> editableTextKey =
      GlobalKey<EditableTextState>();

  @override
  bool get forcePressEnabled => false;

  @override
  bool get selectionEnabled => widget.enabled;

  @override
  void initState() {
    super.initState();
    _focusNode.addListener(_onFocus);
    _controller.addListener(_onText);
    _syncStatic();
  }

  @override
  void didUpdateWidget(FernhillTextField oldWidget) {
    super.didUpdateWidget(oldWidget);
    final oldFocus = oldWidget.focusNode ?? _internalFocusNode;
    if (oldFocus != _focusNode) {
      oldFocus?.removeListener(_onFocus);
      _focusNode.addListener(_onFocus);
    }
    final oldController = oldWidget.controller ?? _internalController;
    if (oldController != _controller) {
      oldController?.removeListener(_onText);
      _controller.addListener(_onText);
    }
    _syncStatic();
  }

  void _syncStatic() {
    _states
      ..update(WidgetState.disabled, !widget.enabled)
      ..update(WidgetState.error, widget.errorText != null);
  }

  void _onFocus() => _states.update(WidgetState.focused, _focusNode.hasFocus);

  // Rebuilds the placeholder when the text goes empty or not.
  void _onText() => setState(() {});

  @override
  void dispose() {
    _focusNode.removeListener(_onFocus);
    _controller.removeListener(_onText);
    _internalController?.dispose();
    _internalFocusNode?.dispose();
    _internalStates?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<Set<WidgetState>>(
      valueListenable: _states,
      builder: (context, states, _) => _build(context, states),
    );
  }

  Widget _build(BuildContext context, Set<WidgetState> states) {
    final theme = BrandTheme.of(context);
    final c = theme.colors;
    final type = theme.typography;
    final radius = BorderRadius.all(Radius.circular(theme.radii.control));
    final focused = states.contains(WidgetState.focused);
    final error = states.contains(WidgetState.error);
    final disabled = states.contains(WidgetState.disabled);
    Color dim(Color color) => theme.stateLayers.dimIfDisabled(color, states);

    final borderColor = dim(
      error
          ? c.error
          : focused
          ? c.primary
          : c.outline,
    );
    final borderWidth = focused || error
        ? theme.borderWidths.focusRing
        : theme.borderWidths.control;
    // A border takes no layout space: it paints over the box's edge. Inset
    // the content by the thickest border (focus ring) at every state, so the
    // box keeps its size and the text never moves when the border thickens.
    final inset = theme.borderWidths.focusRing;
    final textStyle = type.bodyMd.copyWith(color: dim(c.onSurface));
    final message = widget.errorText ?? widget.helperText;

    final input = EditableText(
      key: editableTextKey,
      controller: _controller,
      focusNode: _focusNode,
      readOnly: widget.readOnly || !widget.enabled,
      obscureText: widget.obscureText,
      autofocus: widget.autofocus,
      style: textStyle,
      cursorColor: c.primary,
      backgroundCursorColor: c.onSurfaceMuted,
      selectionColor: c.primary.withValues(alpha: theme.stateLayers.selection),
      selectionControls: widget.enabled ? brandTextSelectionControls : null,
      contextMenuBuilder: widget.enabled ? brandContextMenuBuilder : null,
      keyboardType: widget.keyboardType,
      textInputAction: widget.textInputAction,
      textCapitalization: widget.textCapitalization,
      autofillHints: widget.autofillHints,
      keyboardAppearance: theme.brightness,
      maxLines: widget.obscureText ? 1 : widget.maxLines,
      minLines: widget.minLines,
      inputFormatters: [
        if (widget.maxLength != null)
          LengthLimitingTextInputFormatter(widget.maxLength),
      ],
      onChanged: widget.onChanged,
      onSubmitted: widget.onSubmitted,
      onEditingComplete: widget.onEditingComplete,
      rendererIgnoresPointer: true,
      enableInteractiveSelection: widget.enabled,
    );

    final box = MouseRegion(
      cursor: disabled ? MouseCursor.defer : SystemMouseCursors.text,
      onEnter: (_) => _states.update(WidgetState.hovered, true),
      onExit: (_) => _states.update(WidgetState.hovered, false),
      child: StateLayer(
        // Focus is shown by the border, not a layer.
        states: states.difference({WidgetState.focused}),
        color: c.onSurface,
        borderRadius: radius,
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: c.surface,
            borderRadius: radius,
            border: Border.all(color: borderColor, width: borderWidth),
          ),
          child: Padding(
            padding: EdgeInsets.symmetric(
              horizontal: theme.spacing.insetMd + inset,
              vertical: theme.spacing.gapMd + inset,
            ),
            child: IconTheme.merge(
              data: IconThemeData(
                color: dim(c.onSurfaceMuted),
                size: iconSizeFor(textStyle),
              ),
              child: Row(
                children: [
                  if (widget.prefix != null) ...[
                    widget.prefix!,
                    SizedBox(width: theme.spacing.gapSm),
                  ],
                  Expanded(
                    child: Stack(
                      children: [
                        if (_controller.text.isEmpty &&
                            widget.placeholder != null)
                          Positioned.fill(
                            child: ExcludeSemantics(
                              child: Text(
                                widget.placeholder!,
                                style: textStyle.copyWith(
                                  color: dim(c.onSurfaceMuted),
                                ),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                          ),
                        _gestures.buildGestureDetector(
                          behavior: HitTestBehavior.translucent,
                          child: input,
                        ),
                      ],
                    ),
                  ),
                  if (widget.suffix != null) ...[
                    SizedBox(width: theme.spacing.gapSm),
                    widget.suffix!,
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );

    return Semantics(
      enabled: widget.enabled,
      label: widget.label,
      hint: widget.placeholder,
      onTap: widget.enabled && !widget.readOnly
          ? () => editableTextKey.currentState?.requestKeyboard()
          : null,
      onFocus: widget.enabled ? _focusNode.requestFocus : null,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (widget.label != null) ...[
            ExcludeSemantics(
              child: Text(
                widget.label!,
                style: type.labelMd.copyWith(
                  color: dim(error ? c.error : c.onSurface),
                ),
              ),
            ),
            SizedBox(height: theme.spacing.gapSm),
          ],
          box,
          if (message != null) ...[
            SizedBox(height: theme.spacing.gapSm),
            Semantics(
              liveRegion: widget.errorText != null,
              child: Text(
                message,
                style: type.bodySm.copyWith(
                  color: dim(error ? c.error : c.onSurfaceMuted),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

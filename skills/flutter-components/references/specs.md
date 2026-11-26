> **Load when:** writing or editing a spec in components/components.json (Phase 3, steps 2–5).

`fixtures/fernhill/components.json` (in the plugin) is a complete worked example: button, text field and card.

## Shape of one spec
```json
"button": {
  "type": "button", "tier": "atom", "name": "Button", "status": "proposed",
  "description": "…", "evidence": ["component-7d39256d", "…"],
  "anatomy": [{ "part": "container", "what": "the filled box" }, { "part": "label", "what": "…" }, { "part": "leading-icon", "what": "…", "optional": true, "slot": true }],
  "states": ["hover", "focus", "pressed", "disabled"],
  "foundation": { "stateLayer": "label.foreground", "focus": "ring", "disabled": "dim", "tapTarget": true },
  "tokens": { "container.radius": "{semantic.radius.control}" },
  "variants": { "primary": { "description": "…", "evidence": ["…"], "tokens": { "container.background": "{semantic.color.primary}" }, "states": {} } },
  "sizes": { "medium": { "tokens": { "label.text-style": "{semantic.type.label.lg}" } } },
  "defaults": { "variant": "primary", "size": "medium" },
  "semantics": { "role": "button", "label": "the label text" },
  "api": [
    { "name": "label", "type": "String", "required": true },
    { "name": "onPressed", "type": "VoidCallback?", "required": true, "description": "Null disables the button." },
    { "name": "variant", "type": "<Brand>ButtonVariant", "default": "primary" },
    { "name": "size", "type": "<Brand>ButtonSize", "default": "medium" },
    { "name": "statesController", "type": "WidgetStatesController?" }
  ],
  "behavior": ["Disabled when onPressed is null."], "rules": ["…"], "translations": ["…"]
}
```
- **id** (the key): kebab-case; the widget class is `<Brand><name>` (`FernhillButton`). Variant and size keys are the Dart enum values (camelCase).
- **Token keys** are `<part>.<property>`; the part must be in `anatomy`. Properties and the token group each accepts: colors (`background`, `foreground`, `border-color`, `overlay-color`, `icon-color`, `cursor-color`, `selection-color`, `placeholder-color`, `track-color`, `thumb-color`, `indicator-color`), `text-style` (type), `padding`, `padding-x`, `padding-y`, `gap`, `min-height`, `min-width`, `size` (spacing), `radius`, `border-width`, `elevation`, `opacity` (state), `duration`, `easing` (motion). A color role used here must exist in `semantic.color`: add it to tokens.json first.
- **Merge order** a builder applies: `tokens` → default size → variant → state overrides, states in the order of `states` (a later state wins when several are active). List a key at the lowest level where it is the same for everything above.
- **`api` is the constructor**, in parameter order (`super.key` is implied, last): `name`, Dart `type` as the field declares it, `required`, `default` (a Dart expression; an enum value may be its bare name). Two or more variants need `variant` and sizes need `size`, defaulting to `defaults`; a control with hover, focus or pressed needs `statesController` (`WidgetStatesController?`, goldens force states through it). `checkComponents` enforces these and `scripts/checks/api.mjs` compares the built widget with them.
- **Say what the tokens can't.** Padding that compensates for a thicker focus border, which parts dim when disabled and which don't: write them in `behavior`. A builder sees only the spec.
- **foundation**: `stateLayer` names the color key the hover/press/focus overlay takes (`label.foreground`), or `none` when states are drawn by tokens; `focus` is `ring` (the template FocusRing), `tokens` (the `focus` state map draws it, e.g. a border) or `none`; `disabled` is `dim` (D12), `tokens` or `none`.

## From evidence to variants
- One evidence variant (`component-…` id) usually becomes one spec variant. Two evidence variants that differ only by text or width are one variant; cite both.
- The collector's `hint` and classes suggest names; name variants by role (primary, secondary, outline, ghost, destructive; elevated, filled, outlined), not by class names.
- States come from `states` in the evidence: `forced-pseudo` and `observed` are strong; `attribute` is the site's CSS for a state it never showed. `unchanged` means the site has no style for that state: rely on the foundation (state layer, ring, dim) and say so in `rules`.
- A variant the platform needs but the evidence lacks (a destructive button, a filled card) is allowed only when the direction or the requester asks for it: mark it `derived: true`.

## Decision guide
- Desktop-only evidence (hover-only affordances, very wide dialogs): keep the look, translate the behavior, and write it in `translations`.
- A component seen on one page only, once: still a spec if it's a core type and clearly the brand's; low `count` shows in the review.
- Two looks for the same type that never appear together (marketing site vs. app): ask in the review which one the app uses; specify the app's.

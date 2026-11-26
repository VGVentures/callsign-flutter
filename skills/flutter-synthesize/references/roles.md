> **Load when:** mapping evidence to tokens.json's app roles (Phase 2, step 3).

The required keys are the foundation contract (D08, D17): template code reads them in every brand. Fill each from evidence, else derive it and list the path in `$extensions.forge.derived`.

## Color (`semantic.color`)
| Role | Take it from | Derive when missing |
|---|---|---|
| `surface` | page background | white, flagged |
| `surface-container`, `surface-container-high` | cards, sections, inputs on the page, in rising contrast | two steps of the surface hue toward `on-surface` |
| `surface-raised` (optional) | a shadowed card or sheet on the page | `surface` in light; in dark, where shadows don't show, a `surface-container` step |
| `on-surface`, `on-surface-muted` | body text, secondary text | the darkest/second-darkest neutral |
| `outline`, `outline-muted` | input borders (3:1 on surface), dividers and card borders | from the neutral scale |
| `primary`, `on-primary` | the primary button fill seen most, and its text | — (never derive a brand color) |
| `secondary`, `on-secondary` | a second fill used consistently (tags, secondary buttons) | point at `primary` and log a gap |
| `focus-ring` | the focus outline the site draws (component evidence `focus`) | `primary`, flagged |
| `error`, `success`, `warning`, `info` + `on-*` | status colors in forms, toasts, badges | a status hue from the palette, flagged; `on-*` must pass 4.5:1 |
| `scrim` | a dialog or menu backdrop | black, flagged |

Every `on-<role>` / `<role>` pair, and `on-surface` on any extra `surface-<name>`, is a required 4.5:1 text pair; focus-ring, outline, primary and error need 3:1 against `surface` (advisory, D16).

## State layers (`semantic.state`), opacities into `core.opacity`
`hover`, `pressed`, `focus`: the overlay of the content color that replaces Material ink. Read them from component evidence: a hover that is the content color at an alpha (an `#RRGGBBAA` whose alpha is 1F = 12%) gives the opacity directly; a hover that is a darker fill is a translation (record the observed color, use the nearest opacity, `Confirm? yes`). `disabled`: the dim factor (D12); `selection`: the text-selection highlight; `scrim`: the backdrop opacity. Without evidence derive 0.08 / 0.12 / 0.12 / 0.38 / 0.38 / 0.5 and flag them.

## Type (`semantic.type`)
display, headline, title, body, label × lg/md/sm; `body.md` and `label.md` are required. Map the sizes seen: headings to display/headline/title by size, paragraph text to body, button and field labels to label. Font families are Flutter family names (no CSS stacks); weights only those loaded. Line height is a multiplier (`24px` on `16px` = 1.5).

## Spacing, radius, border width, elevation, motion
- `spacing.inset-sm|inset-md` (padding inside controls and containers), `gap-sm|gap-md` (between items): from component padding and gap evidence, on the core scale.
- `radius.control` (buttons, fields), `radius.container` (cards, sheets); add `chip` for pills (9999).
- `border-width.control`, `border-width.focus-ring` (the focus outline width).
- `elevation.overlay` (dialogs, sheets); add `card` when cards have shadows. Shadows are lists of `{color, x, y, blur, spread}`.
- `motion.state-change`, `motion.overlay` (ms), `motion.easing` (cubic bezier as four numbers) from transition evidence; derive 100 / 300 / `[0.2, 0, 0, 1]` and flag them when none was seen.

## Translation (web evidence → app tokens)
- 1 CSS px = 1 logical pixel. Keep sizes; note when the 390 viewport shows a different mobile size and prefer it for body and label roles.
- `rem` was resolved by the collector; ignore `vw`/clamp() sizes beyond recording the 390 value.
- Hover survives only as a state layer for pointer devices; record that as a rule, not a token per control.
- A spread-only box shadow (`0 0 0 3px`) is a ring: use `focus-ring` color and `border-width.focus-ring`, not elevation.

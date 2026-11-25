> **Load when:** a brand lists Figma files and the file has components (a component page, a UI kit, or COMPONENT_SET nodes in `get_metadata`).
> **Sources:** Figma MCP, in the main session only: `create_session`, `search_design_system`, `get_metadata`, `get_design_context`, `get_variable_defs`, `get_screenshot`. Load the figma-design-to-code skill before the first `get_design_context`.

Figma component sets outrank web components: they are the designers' own variants and states, usually bound to variables. Collect them after `references/figma.md` (variables and styles), into the same `research/<brand>/figma-<n>/` folder, as `component` candidates with `sourceType: "figma"`.

## Find the component sets
1. `search_design_system` for each core type (button, input / text field, checkbox, radio, switch / toggle, chip / tag, badge, avatar, divider, card, list item / cell, app bar / top bar / nav bar, bottom nav / tab bar, dialog / modal, bottom sheet, toast / snackbar, search). Also `get_metadata` on the components page to list every `COMPONENT_SET`.
2. Keep sets that are UI components. Skip icons (an icon library is `kind: "icon"` evidence, one candidate per exported SVG), illustrations, and documentation frames.
3. Record the set's variant properties (for example `Type=Primary|Secondary|Ghost`, `Size=S|M|L`, `State=Default|Hover|Pressed|Focused|Disabled`) as a `rule` candidate per set: `"button variants: Type (Primary, Secondary, Ghost) × Size (S, M, L) × State (5)"`.

## One candidate per visual variant
A variant is one combination of the non-state properties (Type × Size...). For each one:
- **Default**: `get_design_context` on the variant whose state property is Default/Enabled/Rest. Read fills, strokes, stroke weight, corner radius, auto-layout padding and item spacing, height, text style, effects. Write them into `default.styles` with the collector's names (`backgroundColor`, `color`, `borderColor`, `borderWidth`, `borderRadius`, `padding` as `"top right bottom left"` in px, `gap`, `fontFamily`, `fontSize`, `fontWeight`, `lineHeight`, `letterSpacing`, `boxShadow`).
- **Bound variables are the best evidence.** Where a value is bound to a variable or style, record the name next to the value: `"backgroundColor": "#RRGGBB {color/action/primary}"`. Synthesis maps names to tokens.
- **States**: map the state property's values to the collector's states: Hover → `hover`, Pressed/Active → `pressed`, Focused/Focus → `focus`, Disabled → `disabled`, Selected/Checked/On/Active tab → `selected`, Error/Invalid → `error`. For each, read the variant and write `{ "how": "observed", "changed": { only what differs } }`. A state value you can't map stays in a `rule` candidate.
- **Crops**: `get_screenshot` of each variant node into `research/<brand>/figma-<n>/crops/<type>-<n>-<state>.png`, and cite it from `default.crop` and each state's `crop`.
- Put the Figma details in `value.figma`: `{ "fileKey", "nodeId", "set": "<set name>", "props": { "Type": "Primary", "Size": "M" } }`. `id` is `<type>-<short node id>`, `hint` the variant words (`"primary m"`).
- `anatomy`: the layer names of the variant's direct children, normalized to the collector's parts where they match (leading-icon, label, trailing-icon, supporting-text, media, action).

## Decision guide
- Too many combinations (Type × Size × State × Icon × Theme): collect every Type at the default size, then every Size of the main Type only. Note what you skipped as a `rule` candidate.
- A dark-mode variant property (`Theme=Dark`) or variable mode: collect the dark variant as its own candidate with `"hint": "dark"`; synthesis builds the dark theme from it.
- Detached instances or one-off frames on screens are not component sets. Screens are still useful: screenshot 2–4 key screens for the visual review.
- If `get_design_context` is too large for a set, call `get_metadata` for the node tree and `get_design_context` on single variants.
- If the MCP isn't connected or access is denied, mark the source `failed` and ask the requester to share access or export the component page as images. Never rebuild components from memory of the file.

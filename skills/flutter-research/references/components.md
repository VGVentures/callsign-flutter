> **Load when:** checking or adding to component evidence from a website or web app (`research/<brand>/components-<host>/`).
> **Sources:** `scripts/collect/components.mjs`, its `components.json` and `crops/`, Read (to look at crops).

## What the collector does
- Finds candidates on each page at 1440 and 390 wide, by role, tag and class tokens: button, text-field, search-field, checkbox, radio, switch, chip, badge, avatar, divider, card, list-tile, app-bar, bottom-nav, nav-item, tabs, tab, dialog, sheet, toast. `why` says what made it call each one that type.
- Clusters them by their default-state styles: one cluster is one **variant** (primary, secondary and ghost buttons are three). `count` is how many instances it saw across pages and both widths (one element at 1440 and 390 counts twice), `where` up to three of them.
- For each variant, reads the default styles, then:
  - **hover, focus, pressed**: forced with the DevTools protocol (`how: "forced-pseudo"`), transitions frozen. Focus is skipped on things that can't take focus.
  - **disabled, selected, error**: read from an instance on the page that is in that state (`how: "observed"`), otherwise set as an attribute (`disabled`, `checked`, `aria-checked/pressed/selected`, `aria-invalid`) and reverted (`how: "attribute"`).
  - `changed` lists only the properties that differ from the default. A state with no change goes in `unchanged`: evidence that the site has no style for it. So does a state drawn only by the browser (no author CSS rule: Chrome's grey disabled text, its default focus ring), also listed in `browserDefault`, and a pressed state that is just the hover style.
  - Crops every state that changed, plus the default, to `crops/<type>-<n>-<state>-<width>.png`.
- Also writes `spacing` (padding, gap) and `size` (control height) candidates read off the variants.

## Check the output
1. Read `components.json` → `components[].type` counts. Then open the default crop of every variant with Read. A crop that shows something else (a wrapper, an empty box, a cookie banner) means a misclassified candidate.
2. For buttons, text fields, checkboxes and switches, open the state crops. Focus should show a visible ring or border change; if `focus` is in `unchanged`, the site has no focus style: that's a finding for synthesis, not something to fix here.
3. Native checkboxes and radios (`native: true`) draw their checked mark without a style change; the crop is the evidence.
4. Compare with the 390 screenshot from web.mjs: a bottom nav, tab bar or floating action button seen there but missing here needs `--paths` to that page, or a hand-written candidate.

## Add or correct by hand
- **Misclassified**: don't delete it. Add `"noise": "<why>"` to that candidate in `candidates.json` (for example `"not a card: the cookie banner"`) so synthesis skips it and the decision is visible.
- **Missed**: write a `component` candidate in the same shape (`$defs.component` in the evidence schema) into a separate partial, `research/<brand>/components-manual/candidates.json`, with `sourceType: "computed-style"` when you read the values in the browser, or `"vision"` when you estimate them from a screenshot (`why: "estimated from <file>"`). Never invent a state you didn't see.
- **States behind interaction** (an open menu, a dialog only shown after a click, a toast after submitting): don't click to reach them on a live site. Note them as `rule` candidates (`"dialog exists behind 'Delete account', not collected"`) so synthesis lists a gap.

## Decision guide
- Third-party widgets (reviews, chat, cookie consent) are real components on the page but not the brand's. Mark them `noise` with the widget's name.
- A variant only seen in one state (`onlyIn: "disabled"`) has no default twin on the site. Keep it; synthesis decides whether it's a state of another variant.
- Desktop-only styles (hover on a phone app, a 1200px-wide dialog) are still evidence. Synthesis records the translation as a rule.

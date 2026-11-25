---
name: flutter-components
description: Turn component evidence (buttons, text fields, cards... with their states and crops) into components/components.json specs that use only token references, record every core component without evidence as a gap, and run the component review with the requester. Use in /callsign-flutter Phase 3, after tokens are settled, or when re-specifying a component after new evidence.
---

# flutter-components

Inputs: `research/evidence.json` (kind `component`), the settled `tokens/tokens.json`, `brand.config.json` (`direction`, `platforms`). Output: `components/components.json` (schema `schema/component.schema.json`), decisions in `docs/build/decisions.md`. Component builders (Phase 4) write one widget per accepted spec; they never see the evidence, so the spec must say everything they need.

## Work this way
1. **Read the evidence by type.** Run `node scripts/components/summarize.mjs` (or `--type button`). Each variant lists its styles matched to tokens (exact, `≈` near, or `no token`), its states, and the states the site has no style for. Open the default and state crops of each variant you'll specify with Read.
2. **Cluster into components and variants** (`references/specs.md`): one spec per component the evidence supports; one variant per distinct look; sizes only where the evidence shows them. Figma component sets outrank web components.
3. **Write each spec with token refs only.** Every value in `tokens`, `variants.*.tokens`, `variants.*.states.*` and `sizes.*.tokens` is a `{semantic.…}` reference or `none`. A style with `no token` is a tokens question, not a literal: add a semantic role in tokens.json (cite the evidence, log the decision) or record the difference in the spec's `rules`. A `≈` match is a translation: say so in `rules` or `translations`.
4. **Pick the foundation pieces** (`foundation`): which color the state layer uses, whether focus is the ring or drawn by tokens, whether disabled dims. Per-state token overrides only for what the foundation doesn't already draw.
5. **Gaps.** Every core type (D03: button, text-field, checkbox, radio, switch, chip, badge, avatar, icon, divider, card, list-tile, app-bar, bottom-nav, dialog, sheet, toast, search-field) is a spec or a gap with its `why`. A component seen only as noise, or only in one state with no default, is a gap unless the requester says otherwise.
6. **Validate**: `node scripts/validate.mjs` (schema, every ref resolves to the right token group, parts and states are declared, citations resolve).
7. **Component review** (`references/component-review.md`). Skip it with `--yes`: every spec stays `proposed`, logged with `Confirm? yes`.

Gate: `node scripts/validate.mjs` passes with no citation warnings, every spec cites evidence, every variant without evidence is `derived: true`, and every core type is a spec or a gap.

## Do / Don't
- Do write `behavior` sentences a builder can implement without the evidence (what disables it, what it announces, what it sizes to).
- Do put evidence-vs-spec differences in `rules` (a hover that darkens the fill instead of an overlay, a pill radius the tokens don't have): the review shows them first.
- Don't specify a state the evidence never showed unless the platform needs it (disabled, focus); mark the variant or the note accordingly.
- Don't copy web-only behavior into an app component (hover menus, 1200px dialogs): record the translation.

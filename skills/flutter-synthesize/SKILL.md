---
name: flutter-synthesize
description: Turn research/evidence.json into tokens/tokens.json for a Flutter app design system (app color roles, state layers, type roles, spacing, radii, elevation, motion, an optional dark theme, rules as data), fix inaccessible colors, pick logo files, and run the findings review with the requester. Use in /callsign-flutter Phase 2, or when re-deriving tokens after new evidence.
---

# flutter-synthesize

Inputs: `research/evidence.json`, `brand.config.json` (`direction`, `authoritative`, `darkMode`, `fonts`), and the screenshots. Outputs: `tokens/tokens.json` (schema `schema/tokens.schema.json`), `assets/logos/*` and `assets/manifest.min.json`, decisions in `docs/build/decisions.md`, and gaps for anything unsettled. Component evidence is not read here: Phase 3 (`flutter-components`) turns it into specs, from these tokens.

## Work this way
1. **Read the evidence.** Run `node scripts/synthesize/summarize.mjs`: a compact table of the top non-noise values per kind, then every other kind marked `(discovered)`, then a component count. Look at 2–3 screenshots, at 1440 and 390. Don't read `evidence.json` whole.
2. **Separate signal from noise** (`references/noise.md`).
3. **Fill the app roles** (`references/roles.md`). Every key the schema requires is the foundation contract (D08, D17): the template theme reads it, so it must exist, from evidence or derived and listed in `$extensions.forge.derived`.
4. **Model every system the evidence shows**, not just the contract: extra color roles (`primary-container`), extra radii (`chip`), a z-index or haptics system. Extra semantic keys become extra Dart fields; rules go in `$extensions.rules.<system>` as data. Each `(discovered)` kind is a token, a rule or a gap; never drop one silently.
5. **Build scales** only where the evidence shows steps, or a role needs a tint or a state. A derived step says so in `$description: "Derived: <how>"`.
6. **Translate web to app** (`references/roles.md`, Translation): px are logical pixels, desktop type sizes stay unless the 390 evidence shows the mobile size, hover becomes a state-layer opacity. Each translation is a decision with `Confirm? yes`.
7. **Dark theme**, per `brand.config.json` `darkMode`: `evidence` → `theme.dark.semantic` from dark evidence; `derived` → derive and list `theme.dark.semantic.color` in `derived`; `none` → no `theme`. Set `$extensions.forge.darkModeSource`.
8. **Make it accessible.** Run `npm run tokens`. For a failing required pair, run `node scripts/tokens/a11y-variant.mjs <hex> --on <bg>`, add the variant as a new core step, point the role at it, and keep the as-built color in the palette with a `$description`. A failing advisory (non-text) pair is not a build failure: the findings review shows it (D16).
9. **Cite evidence** in `$extensions.forge.evidence` as `{ "<token path>": ["<candidate id>"] }` for every role, font family, radius, spacing role and rule. A token with no evidence is derived (say how) or a gap.
10. **Pick logos** (`references/logos.md`).
11. **Findings review** (`references/findings-review.md`). Skip it with `--yes`.

Gate: `node scripts/validate.mjs` and `npm run tokens -- --strict` pass, every token path has evidence or is listed in `derived`, and every `(discovered)` kind is a token, a rule or a gap.

## Do / Don't
- Do prefer `authoritative` statements, then brand docs, then Figma, then computed styles, then CSS, then image samples.
- Do keep semantic and theme values as references; only `core` holds literals (`checkTokens`).
- Don't invent a type scale, spacing or motion the evidence doesn't show. Use what was seen, round to whole logical pixels, and log a gap.
- Don't name tokens after other brands or UI kits (no Material role names beyond the contract's own).

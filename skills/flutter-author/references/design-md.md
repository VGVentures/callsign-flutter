> **Load when:** writing DESIGN.md prose (Phase 4d), after `npm run docs` has created the file and filled its regions.

`npm run docs` owns everything inside `<!-- generated:* -->` (tables of tokens, components, contrast, usage, gaps). You write the prose around them. `npm run docs -- --check` must pass: every `## n.` section has prose, no region is stale, no value (hex, `0x…`, `px`) or placeholder sits outside a region.

## Rules
- Keep the ten `## n.` headings in order. You may reword a title; never renumber, drop or add a numbered section. Extra material goes under `###` inside the closest section.
- Each section opens with 1–3 sentences on intent (why the brand does this), then checkable rules as bullets that start with a verb ("Use", "Never", "Keep"), then the generated table.
- Name tokens, never values: "`color.primary` on `color.surface`", "`radius.control`". The tables carry the values.
- Only claim what the evidence, specs and decisions say. Cite decisions (`D07`) or evidence ids where a rule came from a judgment call. Anything unknown is a gap, not prose.
- §1 Overview: what the package is for (from `brand.config.json` `role` and `direction`), the platforms, and that it is Material-free.
- §2 Color: what each role is for (surfaces, content, primary vs secondary, status colors), forbidden pairs (`$extensions.rules.neverTextOn`), and how dark mode was made (observed or derived, with the confirmation status).
- §3 Typography: what each role is for; font files present or missing.
- §4–§6: when to use each spacing step, radius and elevation; how hover, press, focus and disabled look (state layer, focus ring, dimming) and the motion tokens.
- §7 Components: one `###` per built component: when to use each variant, one line per notable `behavior` or `rules` entry (evidence vs. spec differences the review accepted).
- §8 Accessibility: tap targets (48 × 48 floor), focus ring, semantics, text scale up to 2.0, and every failing contrast pair with what to do.
- §9 Using the package: wrap in `BrandApp`, read `BrandTheme.of(context)`, never import Material, where the catalog is (`apps/widgetbook`).
- §10 Gaps: one paragraph on what is missing that matters most (the high-priority gaps), pointing to the table.

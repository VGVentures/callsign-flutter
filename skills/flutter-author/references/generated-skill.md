> **Load when:** writing the prose of the generated Claude skill (`.claude/skills/<brand>-flutter-ui/`).

`npm run docs` creates `SKILL.md` from a template and fills its `rules` and `catalog` regions, and writes `references/components.md` (every widget's API, variants, sizes, states, behavior and semantics, from the specs) and `references/tokens.md` (every token and its Dart field) in full. Never edit those two references or the regions; change the specs or tokens and rerun.

## What you write (outside the regions, under "## Composing screens" and below)
- 3–6 short recipes for the screens the brand's `direction` names (a sign-in form, a list with a primary action, a settings page, a confirmation dialog), each a few lines of Dart that uses only built widgets, `BrandTheme.of(context)` values and the foundation. Recipes must compile in principle: real constructor names and parameters from `references/components.md`.
- Which variant to pick when (one primary action per screen, destructive for irreversible actions…), from the specs' variant descriptions and DESIGN.md §7.
- What to do when a needed component is a gap: compose it from the foundation and tokens, and say it is not part of the system yet.
- Keep the frontmatter `description` as generated unless the brand needs a different trigger. Keep the file under about 120 lines; detail belongs in the references.

`npm run docs -- --check` checks this file too: every `##` section needs prose and no values or placeholders outside the regions.

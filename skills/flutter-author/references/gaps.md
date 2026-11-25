> **Load when:** reviewing or extending the gaps backlog (`docs/gaps.json`).

`npm run docs` seeds what it can derive: every component gap and rejected spec, unreviewed specs and derived variants, the foundation's known limits (P-09), font families without files, logos not bundled (D30), failing contrast pairs, a derived dark theme, failed or partial sources. Seeded gaps carry a `key`; when their cause disappears they are closed, never deleted. Ids (`G-01`…) are stable.

## What you do
- Read each open seeded gap and sharpen it: `priority` and `detail` may be edited (your edits survive reruns). `detail` says what was observed, where (evidence id, page, file), and what closes the gap.
- Add authored gaps (no `key`, next free id) for what the seeds can't see:
  - a spec `rules` line the review left open (evidence vs. spec differences, e.g. a pill radius the tokens lack);
  - `translations` that changed behavior (web hover → app) the requester should confirm;
  - verifier findings left after the fix rounds;
  - widgets that were built but fail a guideline you had to skip.
- Types: `component`, `foundation`, `asset`, `accessibility`, `evidence`, `decision`, `content`. Priority **high** blocks correct use (missing brand font files, a failing required text pair, no usable primary button); **medium** degrades quality; **low** is polish.
- `owner` is a role (design lead, design system team, brand team, app team), never a person.
- Then `npm run docs` again so DESIGN.md §10 picks the changes up.

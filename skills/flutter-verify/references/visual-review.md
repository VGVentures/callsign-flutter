> **Load when:** running the visual review in Phase 5 (step 3), or re-running it after a fix round.

Each built widget's golden renders next to the crops of the evidence its spec cites, one tab per component. The renders are **platform goldens**: real text rendering and real input text colors, rendered on this machine for the review only (git-ignored; the committed CI goldens are untouched, D40). Text is a placeholder font when the brand ships no font files, so the requester judges color, shape, spacing, borders, focus rings and dimming. The script also raises findings to look at first: a missing golden, a widget that isn't built, a container that disappears into the page (page-surface background, no border, a shadow that doesn't show) in some theme.

## Rules
1. `npm run review:visual` → renders the platform goldens and writes `.forge/visual-review.json` (`meta`, `components`, `uploads`). `--no-render` reuses the last render.
2. Publish `${CLAUDE_PLUGIN_ROOT}/skills/flutter-verify/assets/visual-review.html` with the Artifact tool and `capabilities: {"db": {}, "user": {}, "assets": {}}`. Copy it to the scratchpad first if the tool needs a writable path.
3. Upload every path in `uploads` as an asset (`asset: true`, `file_paths`, up to 25 per call). Put each returned URL in the matching golden's `url` (by its `platform` path) and crop's `url` (by its `crop` path).
4. Seed the db with one ArtifactData `batch`: `set` `meta/run` and `components/<id>` per component (keep `order`).
5. Give the requester the link. Name the components with findings first. Wait for them to say they're done.
6. Read back `components` with ArtifactData `list`, save them to `.forge/visual-decisions.json` as `{ "components": [...] }`, and run `npm run review:visual:apply -- .forge/visual-decisions.json`. It writes `.forge/visual-fixes.json` (fix round input) and adds a gap per `gap` decision; paste the decision entry it prints into `docs/build/decisions.md`.
7. Fix round: for each item in `visual-fixes.json`, decide whether the spec or the widget is wrong. A spec change is a decision (and goes back through validate); a widget change goes to that family's builder with the note. Then rerun steps 1–6 for the fixed components only. Ask at most twice.

## Do / Don't
- Do treat a findings line as a question for the requester, not a verdict: an invisible static card may be intended (the brand only uses it on another surface).
- Do note in the decision when the difference comes from the web → app translation (desktop hover, px sizes) rather than a bug.
- Don't commit platform goldens or regenerate CI goldens for the review.

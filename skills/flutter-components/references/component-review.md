> **Load when:** running the component checkpoint (Phase 3, step 7), unless `--yes`.

One card per proposed component: the evidence (default and state crops, how each state was read, what changed) next to the proposed spec (anatomy, foundation, the token table, rules) and a preview drawn from the tokens for every variant × state, in light and dark. The requester accepts, asks for changes, or rejects (the spec becomes a gap), and can swap any token for another of the same group. Gaps are listed too: the requester can ask to look for evidence or build one anyway.

## Rules
1. Run `node scripts/components/review.mjs` → `.forge/components-review.json` (`meta`, `components`, `gaps`, `uploads`).
2. Publish `${CLAUDE_PLUGIN_ROOT}/skills/flutter-components/assets/components-review.html` with the Artifact tool and `capabilities: {"db": {}, "user": {}, "assets": {}}`. Copy it to the scratchpad first if the tool needs a writable path.
3. Upload every path in `uploads` as an asset (`asset: true`, `file_paths`, up to 25 per call) and put each returned URL in the matching `cropUrl` (default and state crops, on components and gaps). Upload `meta.fonts` files the same way as the findings review.
4. Seed the db with one ArtifactData `batch`: `set` `meta/run`, `components/<id>` per component and `gaps/<id>` per gap (keep `order`).
5. Give the requester the link. Point out components whose `rules` describe a difference between the evidence and the spec, and variants marked derived. Wait for them to say they're done.
6. Read back `components` and `gaps` with ArtifactData `list`, save them to `.forge/components-decisions.json` as `{ "components": [...], "gaps": [...] }`, and run `node scripts/components/apply-review.mjs .forge/components-decisions.json`. Token edits apply whatever the decision; an edit that fails validation is reverted and listed under rework.
7. Redo every component under rework from its note, then `node scripts/validate.mjs`. If anything material changed, reseed only those components (decision back to `pending`) and ask once more. Ask at most twice.

## Do / Don't
- Do treat a rejected component as final: it is a gap with the requester's note as its `why`.
- Do act on a gap with `request: true`: collect evidence for it (`flutter-research`), or, if the note says to build it anyway, write a spec with every variant `derived: true` and review it.
- Don't build anything in Phase 4 that is not `accepted` (or `proposed` under `--yes`, logged with `Confirm? yes`).

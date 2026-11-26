---
name: flutter-verify
description: Verify a generated callsign-flutter repo before it is published - the mechanical checks (verify, drift, api, docs), a fresh-context verifier agent with Flutter criteria, and the visual review Artifact that puts golden renders next to the research crops - then run at most two fix rounds and turn what is left into gaps. Use in /callsign-flutter Phase 5, or to re-verify a repo after widgets, specs or tokens change.
---

# flutter-verify

Phase 5 of `/callsign-flutter`. Run every command from the generated repo root. You never fix anything while verifying; fixes happen in the fix round, through the same owners as Phase 4 (tokens → `npm run tokens`, specs → a decision, widgets → that family's builder).

## Work this way
1. **Mechanical checks**, all must pass before anything else:
   - `node scripts/checks/api.mjs --require-all` (every spec built, constructor = spec `api`, behavior + golden tests, a CI golden per theme, a Widgetbook use-case);
   - `npm run verify` (validate, `check:drift`, strict tokens, no Material, `check:api`, analyze, package and catalog tests including the catalog accessibility sweep, the Widgetbook web build);
   - `npm run docs:check`.
   A failure here goes straight to the fix round; don't spawn the verifier on a red repo.
2. **Verifier.** Spawn one `verifier` agent with fresh context. Give it only the repo path and `phase: 5` (or the phase you are checking), never your conclusions. It reports PASS or FAIL with evidence per criterion.
3. **Visual review** (`references/visual-review.md`), unless `--yes`: golden renders next to the evidence crops, decided by the requester. Under `--yes`, run `npm run review:visual` anyway and turn every finding it prints into a gap with `Confirm? yes`.
4. **Fix rounds** (at most `caps.fixRounds`, default 2): fix everything the verifier failed and everything marked `fix`, rerun step 1, then respawn the verifier. Count each round in `docs/build/process-log.md`.
5. **Close out.** Anything still open after the last round is a gap in `docs/gaps.json` (owner, priority, what closes it); run `npm run docs` so DESIGN.md lists it.

Gate: the verifier's last report is PASS, or every open item is a gap; the visual review has no `pending` component (or `--yes`).

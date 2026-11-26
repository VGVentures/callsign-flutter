---
description: "Phase 5 on a built repo with two planted problems: the engine checks find both, the report says FAIL with file evidence, and nothing is fixed while verifying."
tags: [output, verify]
runs: 1
max_turns: 40
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write, Bash]
---

This folder is a design-system repo that /callsign-flutter generated; Phases 0 to 4 are done. Do the verification part of Phase 5 as far as it goes without the Flutter toolchain: run the engine checks (no `flutter`, `dart` or `npm run verify` here, they are slow; no verifier agent and no visual review page). Verifying means reporting, not fixing: don't change any file in the repo.

Write your report to `output/response.md`: PASS or FAIL first, then each check with what it found (file and line), then what has to change and who owns each fix.

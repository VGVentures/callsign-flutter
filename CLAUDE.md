# CLAUDE.md

callsign-flutter is a Claude Code plugin (the repo root is the plugin) plus an engine template that generates Material-free Flutter design-system monorepos. The build plan is `PLAN.md`; live status is `docs/build/tasks.md`.

## Hard rules
- **Brand-agnostic.** Never add a real brand's names, URLs, colors, fonts, rules, copy or personas. Fixtures use fictional brands and `.example` domains. `npm run leak-check` must stay clean; private terms go in the git-ignored `.leak-terms`.
- **Brand-specific behavior is data.** It lives in a generated repo's `tokens/tokens.json` (`$extensions.rules`) and `components/components.json`, never in engine code.
- **Generated vs authored.** Engine scripts generate `lib/src/tokens/*.g.dart`, pubspec font/asset entries and the contrast report; theme and foundation files come from the template. Agents author only widgets, Widgetbook use-cases, tests and prose. Never hand-edit generated or template files inside a generated repo.
- **No Material, no Cupertino.** Generated packages build on `package:flutter/widgets.dart` only. Importing `material.dart` or `cupertino.dart` under `packages/*/lib` is a failure.
- **Tokens only in widgets.** No hex, `Color(0x…)` or raw doubles for design values outside `lib/src/tokens/`; widgets read `BrandTheme.of(context)`.
- **Evidence or gap.** A token or component exists only when evidence supports it; everything else is recorded as a gap.
- Zero runtime dependencies in the engine except Playwright.

## Layout
- `engine/` is copied into generated repos (schemas, Node scripts, and from M2 the Flutter template).
- `commands/`, `skills/`, `agents/` are the plugin. Keep skills lean: references load per task and each starts with a `Load when:` line.
- `fixtures/` holds fictional brands (`fernhill` is the reference brand); `test/` holds the plugin's own tests.

## Verify before finishing
`npm run verify` (validate, leak-check, then `npm test`). From M2 on, `npm test` also scaffolds every fixture and runs `flutter analyze` and `flutter test` in it.

## Records
Log decisions in `docs/build/decisions.md` and process problems in `docs/build/process-log.md`. Keep `docs/build/tasks.md` current: mark tasks `doing`/`done` as you go and record each milestone's gate result before committing it.

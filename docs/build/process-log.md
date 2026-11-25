# Process log

Gaps, findings and issues in the build process itself. Feeds the retro at the end of each milestone.

| ID | Milestone | Finding | Fix / follow-up |
|---|---|---|---|
| P-01 | M0 | Schema errors short-circuit the cross-field checks, so an unresolved token ref in a file that also has schema errors is reported only after the schema errors are fixed. | Accepted: tests call `checkTokens` directly on otherwise-valid tokens. |
| P-02 | M0 | The `build/` line in .gitignore (for Flutter build output) also ignored `docs/build/`, so the build records were silently untracked. | Added `!docs/build/`. Check `git status` for every new top-level folder before committing. |
| P-03 | M1 | Alchemist's CI golden renderer ignores `Opacity` and `FadeTransition` layers (checked with a plain red box), so disabled states dimmed with `Opacity` looked enabled in goldens while widget tests passed. | Dim colors instead (D12). Look at every new golden image, not just the pass/fail. |
| P-04 | M1 | The zero-dep validator dropped keywords next to a `$ref`, so `required` lists added beside a `$ref` were silently not enforced. | `deref` now merges siblings over the target (draft 2020-12 behavior); the D08 test covers it. |
| P-05 | M1 | very_good_analysis 11 (Dart 3.13) wants `const new(...)` constructors (`unnecessary_type_name_in_constructor`); `dart fix` does not touch `*.g.dart`. | The token emitter must write `new(` constructors, `package:` imports in sorted order and int literals for whole numbers. |
| P-06 | M1 | `FocusableActionDetector.onShowHoverHighlight` never fires for a mouse that only moves (it waits for the highlight mode to change), and a non-container `Semantics` below `Focus` split the button into two semantics nodes. | Hover comes from a `MouseRegion`; the button's `Semantics(container: true)` sits above the focus detector. Tap-target padding sits inside the interactive region so it is part of the hit area and semantics node. |
| P-07 | M1 | Fernhill's derived dark theme keeps the light `focus-ring` (`sky.600`), about 2.7:1 against the dark surface, under WCAG's 3:1 for non-text. The palette has no lighter sky. | Token gap for the fixture, not engine code. Synthesis (M4) should check focus-ring contrast per theme and flag it in the findings review. |
| P-08 | M1 | `very_good create flutter_package` adds a per-package `.github/` (CI, issue templates), `coverage_badge.svg`, an MIT `LICENSE` and an example class, none of which belong in a private monorepo package. Its post-generate `pub get` also fails until the workspace root exists. | Removed by hand; M2's scaffold writes the root pubspec first and strips these files. |
| P-09 | M1 | Known gaps in the Material-free foundation, accepted for v1: no iOS edge-swipe back (Cupertino), English-only context-menu labels (Material keeps them in `MaterialLocalizations`), no collapsed-cursor handle, icon sizes do not follow text scale. | Listed here for the gaps backlog generated in M5. |

# Build task list

Plan: `PLAN.md`. Status values: todo · doing · done · blocked. Each milestone ends with its gate: commands pass, then one verifier pass (from M2 on), then these logs are updated and the milestone is committed.

## Budget (hard caps)
| Cap | Limit | Used |
|---|---|---|
| Builder subagents running at once | 2 | 1 (M4) |
| Builder spawns, whole build | 10 | 3 (M4: the two review pages; M5: two component builders, one fix round on one of them) |
| Verifiers per milestone | 1 (+2 fix rounds) | M2: 1, 1 fix round; M3: 1, 1 fix round; M4: 1, 1 fix round; M5: 1, 1 fix round; M6: 1, 1 fix round |
| Eval runs | 12 (+6 retry) | 13 (M6: 12 trigger arms + 1 output run) |

## M0 · Bootstrap — done
| Task | Status |
|---|---|
| Repo skeleton: package.json, .gitignore, .gitattributes, README | done |
| `.claude-plugin/{plugin,marketplace}.json` | done |
| CLAUDE.md (brand-agnostic, generated vs authored, no Material, tokens only, records) | done |
| `docs/build/{tasks,decisions,process-log}.md`, pointer in PLAN.md | done |
| leak-check port (+ Dart `0xAARRGGBB` literals, `.dart`/`.arb` files) + config | done |
| Zero-dep validator (`validate`, new `checkConfig`, new `checkTokens` ref check) | done |
| Schemas: evidence (verbatim), brand.config (adapted, D06), tokens (app UI, D07) | done |
| `fixtures/fernhill` config + tokens (light + derived dark); invalid fixtures | done |
| Test runner + schema and leak-check suites | done |

**Gate:** `npm run verify` green; leak-check catches a planted term, hex, Dart color and font.

**Gate result: PASS** (2026-11-24). `npm run verify`: fernhill config + tokens `ok`, leak-check clean (27 files), schema suite 7/7, leak-check suite 6/6. `claude plugin validate .` passed (advice only: add an install line to the README once the repo has a remote). No verifier pass: verifiers start in M2.

## M1 · Reference output by hand (fernhill) — done
Lives in `fixtures/fernhill/expected/` (a pub workspace, D10). It is the known-good target that M2's scaffold and emitter must reproduce.

| Task | Status |
|---|---|
| `very_good create` monorepo skeleton for fernhill (`packages/fernhill_ui`, `apps/widgetbook`) | done |
| Hand-written token Dart files matching `fixtures/fernhill/expected/tokens/tokens.json` | done |
| Theme: BrandTheme, BrandThemeData (lerp, light/dark), AnimatedBrandTheme, BrandApp | done |
| Foundation: interaction states, focus ring, press feedback, overlay helpers, text selection controls, icons | done |
| Components: button, text field, card | done |
| Widgetbook use-cases + theme/text-scale addons | done |
| alchemist goldens (variant × state × theme), semantics/guideline tests | done |
| No-Material check | done |
| Foundation contract in tokens schema (D08) + validator `$ref` sibling fix | done |

**Gate:** analyze, test and goldens green, with no Material import.

**Gate result: PASS** (2026-11-24). `npm run verify`: validate ok (2 files), leak-check clean (106 files), schema suite 8/8, leak-check suite 6/6, no-material suite 2/2, reference repo: `flutter analyze` no issues (workspace root), `fernhill_ui` 83 tests incl. 10 golden files (100% line coverage), widgetbook 3 tests. `flutter build web` of the catalog compiles. No verifier pass: verifiers start in M2.

Carry into M2:
- The token emitter must reproduce `packages/fernhill_ui/lib/src/tokens/*.g.dart` after `dart format` (layout and naming in D09).
- The scaffold must strip what `very_good create flutter_package` adds that a monorepo package does not want: per-package `.github/`, `coverage_badge.svg`, the MIT `LICENSE`, the example `src/<pkg>.dart` and its test (P-08).
- Template files: everything under `lib/src/theme/` and `lib/src/foundation/`, `test/flutter_test_config.dart`, `test/helpers/`, `test/src/theme/`, `test/src/foundation/`, `test/src/no_material_test.dart`, the root and app pubspecs. Authored: `lib/src/widgets/`, widget tests and goldens, `apps/widgetbook/lib/use_cases/`.

## M2 · Engine template + scaffold — done
| Task | Status |
|---|---|
| Extract M1 into `engine/flutter/` with `{{brand}}` placeholders (`template/` always rewritten, `seed/` written once, D14) | done |
| `scripts/scaffold.mjs` (template render, no `very_good create`, D14) | done |
| Dart token emitter + contrast report (`npm run tokens`, D16) | done |
| `npm test`: scaffold every fixture, run `flutter analyze && flutter test` | done |
| Second fixture `north-quay` (light-only, other name shapes) | done |

**Gate:** scaffolding each fixture gives a repo where `flutter analyze && flutter test` pass.

**Gate result: PASS** (2026-11-25). `npm run verify` from a clean `out/`: validate ok (4 files), leak-check clean, schema/leak-check/no-material/token-emitter suites, scaffold suite 9/9 (fernhill template and generated files byte-identical to the reference repo, `--update` a no-op, bad inputs fail before any write); then pub get, `flutter analyze` (no issues) and `flutter test` for the reference repo (83 + 3), the fernhill scaffold (48 + 3) and the north-quay scaffold (47 + 1 skipped + 3). Each scaffold is `dart format` clean, and its own `npm run verify` passes. Verifier (fresh context): PASS on all 7 criteria, including the gate, brand-agnostic template, no Material, D08-only reads (a required-keys-only, light-only brand scaffolds and tests clean) and adversarial inputs. One fix round: a scaffold that rejected its inputs left a partial repo, so the token-name and font-file checks now run before the first write (tested).

Carry into M3+:
- Open decisions settled 2026-11-25 (owner took every recommendation): D14 confirmed and PLAN.md updated; light-only brands default to the light theme (D15, `BrandTokens.hasDarkTheme`); `on-success`/`on-warning`/`on-info` joined the contract (D17), so M4 synthesis must fill them; failing non-text contrast warns and goes to the M4 findings review (D16); fernhill's tokens moved to `fixtures/fernhill/tokens.json` (P-13); `package-lock.json` committed.
- The Widgetbook tokens page uses a fixed tile width (verifier, minor; app code, not the package). Revisit in the M6 visual review.
- PLAN.md's per-repo `dart run widgetbook` web build is not in `npm test` yet; it belongs to M6's verify.
- The reference repo is checked for template and generated files only; it carries no `scripts/`, `schema/`, `package.json` or `brand.config.json` copy.

## M3 · Research port + component collector — done
| Task | Status |
|---|---|
| Port collect/{web,assets,sample-image,merge-evidence}.mjs, preflight, research references, source-researcher agent | done |
| `collect/components.mjs` (candidates, forced states via CDP, crops) + `component` evidence kind | done |
| Figma component-set reference | done |
| `test/challenge-site` + collect test | done |

**Gate:** the collect test against `test/challenge-site` finds button/input/card candidates with their states.

**Gate result: PASS** (2026-11-25). `npm run verify` from a clean `out/`: validate ok, leak-check clean (210 files), then every suite: collectors 8/8 (web on `fixtures/fernhill/site`, merge ids and redirects, bot wall, asset folder and zip, sample-image), component collector 36/36 (25 variants of 19 types on `test/challenge-site` at 1440 and 390, each with exactly the expected states, how each was read, crops, `browserDefault` lists; look-alikes skipped; strict-CSP page; inline-style states; evidence validates with `checkEvidence`), scaffold 9/9, and pub get / analyze / test of the reference repo and both scaffolds (unchanged from M2). Verifier (fresh context): FAIL on the first pass (strict CSP, containers taking children's states, a lost crop, browser-default styles recorded as brand states, pressed copying hover, radio group revert, a test that ignored extra states); one fix round (D23, P-20), then PASS on all six findings, with one new low finding (inline-style states read as browser defaults), fixed and tested, and cosmetic leftovers in `assets.mjs`, removed.

Carry into M4+:
- Component evidence: weigh `observed` over `attribute`; `unchanged` and `browserDefault` mean the site has no style for that state (D19, D20, D23).
- Owner settled 2026-11-25: D18 and D19 confirmed; the orchestrator's intake gets an optional question for public form and settings pages, passed to the collectors as `--paths` (P-17); family-wide asset packages stay refused until multi-brand is in scope.
- Third-party widgets are collected as real components; researchers mark them `noise` (references/components.md).

## M4 · Synthesis + component specs — done
| Task | Status |
|---|---|
| Port synthesize (summarize, findings, apply-findings, findings.html) with app roles | done |
| `component.schema.json` + `flutter-components` skill | done |
| Component review Artifact | done |

**Gate:** the synthesize suite passes, and fixture specs validate and contain only token refs.

**Gate result: PASS** (2026-11-25). `npm run verify` from a clean `out/`: validate ok (7 fixture files, including both `components.json` and fernhill's `evidence.json`), leak-check clean (262 files), then every suite: schemas 9/9, synthesize 18/18 (findings on both fixtures, the failing dark focus ring as a contrast check, discovery, apply keeps tokens valid, hostile values refused), component specs 18/18 (fixture specs validate, cite evidence that exists, hold only `{semantic.…}` refs and no literal anywhere, cover every core type; the schema and `checkComponents` reject planted problems; stable component ids; apply-review refuses edits outside the spec), review pages 8/8 (both pages in Chromium on a stubbed db: render, write the fields the apply scripts read, the page's writes round-trip through apply into valid files, hostile text escaped, no sideways scroll at 390), scaffold 11/11 (byte-identical to the reference; `--components` lands and validates; a bad spec is refused before any write), collectors and the M3 gate, and pub get / analyze / test of the reference repo and both scaffolds. Verifier (fresh context): FAIL on the first pass (apply scripts wrote invalid files from page input; the text-field spec would not rebuild M1's padding and disabled dimming; `checkComponents` holes), one fix round (P-25 to P-27), then PASS on all 8 criteria. Two low findings from the re-check (CSS font stacks and out-of-range easing accepted as edits) fixed and tested; two left as notes below.

Carry into M5+:
- Owner settled 2026-11-25 (took every recommendation): D25 (spec shape), D28 (fixture specs follow M1, not the evidence), D29 (neutral review-page chrome) and D30 (logos not bundled, a gap per brand) confirmed; the orchestrator command joins M5.
- M5 builders read `components/components.json` only. The text-field `behavior` lines carry what tokens can't (padding compensation, dimming scope, error over focus); the M5 gate is the real test of whether specs are complete enough (P-27).
- `checkComponents` still accepts an empty variant token map and a size named like a variant (verifier, low). Tighten if M5 builders trip on either.
- The component review preview is an approximation; golden renders next to evidence crops are M6's visual review (D31).
- No `commands/callsign-flutter.md` orchestrator yet: Phases 2 and 3 are runnable through the skills and scripts. The orchestrator is now an M5 task (owner, 2026-11-25), written after the component-builder agent exists.

## M5 · Authoring — done
| Task | Status |
|---|---|
| `flutter-author` skill: one reference per core component | done (SKILL.md, conventions, testing, widgetbook, 19 component references, design-md, gaps, generated-skill) |
| `component-builder` agent | done (`agents/component-builder.md`, D36) |
| DESIGN.md generation, gaps backlog, generated Claude skill | done (`engine/scripts/docs/build.mjs`, `schema/gaps.schema.json`, `npm run docs` / `docs:check`, D34) |
| `commands/callsign-flutter.md` orchestrator: phases 0–6, gates, caps, `.forge/state.json`, `--config/--yes/--resume` | done (plus `scaffold.mjs --engine-only` for Phase 0, D35) |
| Gate harness `scripts/rebuild-gate.mjs` + self-test | done (D33) |

**Gate:** agents rebuild M1's components from specs and the goldens match.

**Gate result: PASS** (2026-11-25). Two opus component builders (button; text-field + card) built from `components/components.json` alone in `out/m5-gate/fernhill_design_system`. `node scripts/rebuild-gate.mjs check` (M1's own golden and behavior tests against the rebuilt widgets, committed PNGs, no regeneration): round 1, 6/10 goldens (P-31); fix round 1 (icon-size spec line clarified, same builder), 7/10; the 3 text-field misses were M1's own padding shift (P-32), fixed in the reference with the owner's approval (D38); final: **10/10 goldens, 25/25 reference behavior tests**. The built repo on its own: analyze clean, 134 package + 3 Widgetbook tests, no Material, no literals in widgets. `npm run verify` green (validate, leak-check, every suite including generated docs and the rebuild-gate harness, then pub get / analyze / test of the reference repo and both scaffolds). Verifier (fresh context): FAIL on the first pass on records only (P-34), with five functional findings; fix round 1 fixed records and findings, each with a test.

Carry into M6+:
- Owner settled 2026-11-25 (took every recommendation): fix M1's text field (D38); keep the prose `API:` line for M5, structured `api` field in M6 (D32); DESIGN.md sections and gap priorities as proposed (D34); template bugs from the builders go first in M6; commit after the gate.
- `docs:check` is not in the generated repo's `npm run verify` (a fresh scaffold has no prose); the orchestrator's Phase 4 gate runs it. M6's verifier should run it too.
- `--check` enforces DESIGN.md heading numbers, not titles; skills cite build-record ids (D…, P…) a plugin user doesn't have (verifier, low).
- Budget left: 7 builder spawns.

## M6 · Verification — done
| Task | Status |
|---|---|
| Verifier agent with Flutter criteria (`agents/verifier.md`) and the `flutter-verify` skill (Phase 5) | done (D44) |
| Token-drift and no-Material checks (`check:drift`: generated files, literals in widgets, barrel imports), a11y guideline sweep over the catalog | done (D42, D43) |
| Visual review Artifact (`review:visual`, page, `review:visual:apply`) with the invisible-container check | done (D44) |
| CI workflow (very_good_workflows) in the template | done (D46; not yet run on GitHub) |
| Trigger/output evals (`claude plugin eval`) | done (D47) |
| Template fix first: `BrandInteractive` stays focusable after an enabled → disabled rebuild (P-33), with a regression test; update the reference repo to match | done (D41, P-35) |
| Structured `api` field in `component.schema.json`, checked by `checkComponents` and the verifier (D32) | done (D39; `check:api`, `--require-all` coverage) |
| Template barrel imports inside `lib/` (P-33); a golden strategy for `EditableText` text color (alchemist draws it black) | done (D42, D40) |
| Visual review: fernhill's dark elevated card is surface on surface with an invisible shadow (fixture token question, P-33) | done (D45: `surface-raised` role) |
| Widgetbook web build in verify (carried from M2) | done (generated `verify` and `npm test`) |

**Gate:** whole-build verifier PASS.

**Evals** (2026-11-25, `claude plugin eval`, results local and git-ignored under `evals/results/`): trigger suite, 6 cases × 1 run per arm (with and without the plugin; `--runs 1` overrides the default 3 to stay in budget): **6/6 pass** with the plugin, the 4 positive cases fire nothing without it (mean Δ 0.67), the 2 negatives fire none of our skills; $1.67. `output-verify`, 1 run, `--scaffold`: **6/6 graders** (skill loaded, FAIL report naming the card's raw `12` and the button's `expand` default, neither file changed); $0.47. Eval runs used: 13 of 12 (+6 retry) counting each arm.

**Gate result: PASS** (2026-11-25). `npm run verify` from the repo root: validate ok, leak-check clean (335 files, generic checks only: no `.leak-terms` in this worktree), then all 36 steps: every earlier suite, plus repo checks 10/10 (token drift, literals, barrel imports, api parser and coverage), plugin structure 4/4, visual review 8/8 (platform render, invisible-container check, page in Chromium, apply round trip, hostile input), the rebuild gate, and pub get / analyze / test for the reference repo (86 package + 29 catalog tests, including the a11y sweep's self-test and 28 sweep cases) and both scaffolds, each now also building its Widgetbook for the web. Evals above. Verifier (fresh context): FAIL on the first pass (the sweep's tap-target checks never ran, P-42; holes in drift, the api parser and apply-visual, a self-contradicting verifier instruction, P-43); fix round 1, then PASS on every item, with a scratch-copy probe (a 20px target planted in the card use-case fails 8 sweep cases) and the verifier's 16 parser variants rerun.

Carry into M7+:
- Owner decisions settled 2026-11-25: D45 (a `surface-raised` role), D46 (coverage 80, Flutter 3.47.x), D42 (strict number rule kept). The CI workflow has never run on GitHub (M7).
- The CI workflow's first real run is M7's live run (Phase 6 now watches it).
- Known lexical limits of `check:drift` (verifier notes, low): hex inside strings, `ElasticOutCurve()`-style curve constructors, a barrel `export`; api defaults compare as text (`const <K, V>{}` vs `const {}`).
- No trigger evals yet for flutter-research and flutter-synthesize; eval results are local only.
- leak-check runs generic checks only until the owner adds a `.leak-terms` file.

## M7 · Live run — todo
| Task | Status |
|---|---|
| `/callsign-flutter` on a real site + Figma file | todo |
| Retro in process-log, fixes back into skills | todo |

**Gate:** the requester signs off on the review docs.

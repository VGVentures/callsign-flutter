# Process log

Gaps, findings and issues in the build process itself. Feeds the retro at the end of each milestone.

| ID | Milestone | Finding | Fix / follow-up |
|---|---|---|---|
| P-01 | M0 | Schema errors short-circuit the cross-field checks, so an unresolved token ref in a file that also has schema errors is reported only after the schema errors are fixed. | Accepted: tests call `checkTokens` directly on otherwise-valid tokens. |
| P-02 | M0 | The `build/` line in .gitignore (for Flutter build output) also ignored `docs/build/`, so the build records were silently untracked. | Added `!docs/build/`. Check `git status` for every new top-level folder before committing. |

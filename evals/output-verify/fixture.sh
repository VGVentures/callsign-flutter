#!/usr/bin/env bash
# Seeds the working directory with a built fernhill repo that has two planted problems (scripts/eval-seed.mjs).
set -euo pipefail
PLUGIN="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
node "$PLUGIN/scripts/eval-seed.mjs" built .

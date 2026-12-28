#!/usr/bin/env bash
# ktlint with the project's .editorconfig: ktlint.sh all|changed|file <file>.
# `file` formats that one file; `changed` and `all` only report.
set -euo pipefail

mode=${1:?usage: ktlint.sh all|changed|file <file>}
command -v ktlint >/dev/null || { echo "ktlint: not installed: brew install ktlint" >&2; exit 1; }
# Without the summary table ktlint ends with: the hook shows the last lines only.
quiet() { sed '/^Summary of violations/,$d'; }
case "$mode" in
  file) ktlint --log-level=error --format "$2" | quiet; exit ;;
  all) list=(git ls-files -z -- '*.kt' '*.kts') ;;
  changed) list=(bash -c "git diff -z --name-only --diff-filter=d HEAD -- '*.kt' '*.kts'; git ls-files -z -o --exclude-standard -- '*.kt' '*.kts'") ;;
  *) echo "usage: ktlint.sh all|changed|file <file>" >&2; exit 2 ;;
esac
"${list[@]}" | xargs -0 sh -c '[ $# -eq 0 ] || exec ktlint --log-level=error "$@"' sh | quiet

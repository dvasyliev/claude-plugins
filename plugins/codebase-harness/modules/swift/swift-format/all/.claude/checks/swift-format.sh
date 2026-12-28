#!/usr/bin/env bash
# swift-format with the project's own .swift-format: swift-format.sh all|changed|file <file>.
# `file` formats that one file; `changed` and `all` only report.
set -euo pipefail

case "${1:?usage: swift-format.sh all|changed|file <file>}" in
  file) exec swift format -i "$2" ;;
  all) list=(git ls-files -z -- '*.swift') ;;
  changed) list=(bash -c "git diff -z --name-only --diff-filter=d HEAD -- '*.swift'; git ls-files -z -o --exclude-standard -- '*.swift'") ;;
  *) echo "usage: swift-format.sh all|changed|file <file>" >&2; exit 2 ;;
esac
"${list[@]}" | xargs -0 sh -c '[ $# -eq 0 ] || exec swift format lint --strict "$@"' sh

#!/usr/bin/env bash
# New copied code (jscpd): blocks of 15 lines or more, outside tests, that the last commit does not have. Older copies do not count.
# dupes.sh [file...]: with files (paths from the top folder), only the copies that touch one of them.
# A .jscpd.json at the top replaces the size and the list of ignored files.
# Exits 0 with none, 1 with a list of them, 2 when jscpd did not run.
set -uo pipefail

cd "$(git rev-parse --show-toplevel 2>/dev/null || echo .)" || exit 2
git rev-parse -q --verify HEAD >/dev/null 2>&1 || exit 0

options=(--min-lines 15 --ignore "**/test/**,**/tests/**,**/__tests__/**,**/androidTest/**,**/*Tests/**,**/*.test.*,**/*.spec.*,**/*_test.*,**/*_tests.*,**/test_*.py,**/tests.rs,**/target/**,**/.build/**,**/DerivedData/**")
[ -f .jscpd.json ] && options=()

out=$(mktemp -d) || exit 2
trap 'rm -rf "$out"' EXIT
log=$(npx -y jscpd@5.4.3 . ${options[@]+"${options[@]}"} --format "javascript,typescript,jsx,tsx,python,rust,swift,kotlin" \
  --baseline-from-ref HEAD --reporters json --silent -o "$out" 2>&1)
status=$?
if [ ! -f "$out/jscpd-report.json" ]; then
  [ "$status" -eq 0 ] && exit 0
  echo "dupes: jscpd did not run: $log" >&2
  exit 2
fi

new=$(jq -r '$ARGS.positional as $files | .duplicates[] | select(.isNew)
  | select($files == [] or any(.firstFile.name, .secondFile.name; IN($files[])))
  | "  \(.lines) lines: \(.firstFile.name):\(.firstFile.start) and \(.secondFile.name):\(.secondFile.start)"' \
  "$out/jscpd-report.json" --args "$@") || exit 2
[ -z "$new" ] && exit 0
printf 'New copied code:\n%s\n' "$new"
exit 1

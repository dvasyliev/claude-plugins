#!/usr/bin/env bash
# Usage: on-changed.sh '<glob>' <command> [args...]
# Runs the command on the files that changed since HEAD (tracked, not deleted) and the untracked ones git does not
# ignore, keeping those whose path matches the glob. Does nothing, and succeeds, when there are none.

pattern=$1
shift
files=()
while IFS= read -r -d '' file; do
  # shellcheck disable=SC2254
  case $file in $pattern) files+=("$file") ;; esac
done < <(
  git diff --name-only -z --relative --diff-filter=d HEAD 2>/dev/null
  git ls-files -z --others --exclude-standard
)
[ "${#files[@]}" -eq 0 ] && exit 0
exec "$@" "${files[@]}"

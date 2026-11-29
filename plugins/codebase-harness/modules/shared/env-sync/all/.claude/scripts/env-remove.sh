#!/usr/bin/env bash
# Removes variables from every env file of the project (.env, .env.local, .env.example, ...)
# without printing their values, so an agent can remove what it may not read:
#   bash .claude/scripts/env-remove.sh NAME [...]
# A commented-out `# NAME=` line goes too. Prints only file and variable names.
set -euo pipefail
if [ $# -eq 0 ]; then
  echo "usage: env-remove.sh NAME [...]" >&2
  exit 2
fi
for name in "$@"; do
  if [[ ! "$name" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]]; then
    echo "not a variable name: $name" >&2
    exit 2
  fi
done

shopt -s nullglob
for file in .env .env.*; do
  [ -f "$file" ] || continue
  for name in "$@"; do
    NAME=$name perl -ne '$f = 1 if /^\s*#?\s*(?:export\s+)?\Q$ENV{NAME}\E\s*=/; END { exit !$f }' "$file" || continue
    NAME=$name perl -i -ne 'print unless /^\s*#?\s*(?:export\s+)?\Q$ENV{NAME}\E\s*=/' "$file"
    echo "$file: $name removed"
  done
done

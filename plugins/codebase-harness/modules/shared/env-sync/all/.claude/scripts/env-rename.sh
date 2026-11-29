#!/usr/bin/env bash
# Renames variables in every env file of the project (.env, .env.local, .env.example, ...)
# without printing their values, so an agent can rename what it may not read:
#   bash .claude/scripts/env-rename.sh OLD_NAME=NEW_NAME [...]
# A commented-out `# OLD_NAME=` line is renamed too. Prints only file and variable names.
set -euo pipefail
name='[A-Za-z_][A-Za-z0-9_]*'
if [ $# -eq 0 ]; then
  echo "usage: env-rename.sh OLD_NAME=NEW_NAME [...]" >&2
  exit 2
fi
for pair in "$@"; do
  if [[ ! "$pair" =~ ^$name=$name$ ]]; then
    echo "not OLD_NAME=NEW_NAME: $pair" >&2
    exit 2
  fi
done

shopt -s nullglob
for file in .env .env.*; do
  [ -f "$file" ] || continue
  for pair in "$@"; do
    old=${pair%%=*} new=${pair#*=}
    has() { perl -ne "\$f = 1 if /^\\s*#?\\s*(?:export\\s+)?$1\\s*=/; END { exit !\$f }" "$file"; }
    has "$old" || continue
    if has "$new"; then
      echo "$file: $new is there already; $old left as it is"
      continue
    fi
    OLD=$old NEW=$new perl -i -pe 's/^(\s*#?\s*(?:export\s+)?)\Q$ENV{OLD}\E(?=\s*=)/$1$ENV{NEW}/' "$file"
    echo "$file: $old -> $new"
  done
done

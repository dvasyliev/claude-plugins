#!/usr/bin/env bash
# Sends one variable's value from the local env file (.env.local, else .env) to the host's CLI
# on its standard input, never printing it, so an agent can copy what it may not read:
#   bash .claude/scripts/env-to-host.sh NAME -- vercel env add NEW_NAME production --sensitive
# Prints only what the CLI prints. Fails when the local file lacks NAME or it is empty.
set -euo pipefail
name=${1:-}
if [[ ! "$name" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || [ "${2:-}" != "--" ] || [ $# -lt 3 ]; then
  echo "usage: env-to-host.sh NAME -- <host CLI command that reads the value on stdin>" >&2
  exit 2
fi
shift 2
local_file=""
for f in .env.local .env; do
  if [ -f "$f" ]; then local_file=$f; break; fi
done
[ -n "$local_file" ] || { echo "env-to-host: no .env.local or .env" >&2; exit 2; }

value=$(NAME=$name perl -ne '
  if (/^\s*(?:export\s+)?\Q$ENV{NAME}\E\s*=\s*(.*?)\s*$/) {
    my $v = $1; $v =~ s/^(["\x27])(.*)\1$/$2/; print $v; exit;
  }' "$local_file")
[ -n "$value" ] || { echo "env-to-host: $local_file has no value for $name" >&2; exit 1; }
printf '%s' "$value" | "$@"

#!/usr/bin/env bash
# Runs one of the harness hooks, from the plugin's hooks.json: run.sh <hook name>.
# Does nothing (exit 0, no output) when
# - the project has no .claude/harness.json (the plugin is enabled for the user, so it sees every project);
# - the hook belongs to a module (context-size) the project does not list in harness.json;
# - the project still registers its own copy of the hook in .claude/settings.json or settings.local.json (a project not updated yet,
#   or one that edited its copy): that one runs, so the hook does not run twice.
# The hook gets the event JSON on stdin and CLAUDE_PROJECT_DIR as it came; check-all.sh stays in the project's modules too (the
# `check` script and CI run it), so it is read from there.

name=${1:-}
project=${CLAUDE_PROJECT_DIR:-}
here=$(cd "$(dirname "$0")" && pwd)
[ -n "$name" ] && [ -f "$project/.claude/harness.json" ] && command -v jq >/dev/null 2>&1 || exit 0

case "$name" in
  context-size) jq -e '.modules // [] | index("context-size")' "$project/.claude/harness.json" >/dev/null 2>&1 || exit 0 ;;
esac

for settings in "$project/.claude/settings.json" "$project/.claude/settings.local.json"; do
  [ -f "$project/.claude/hooks/$name.sh" ] && [ -f "$settings" ] &&
    jq -e --arg n ".claude/hooks/$name.sh" '[.hooks[]?[]?.hooks[]?.command // empty] | any(contains($n))' "$settings" >/dev/null 2>&1 && exit 0
done

script="$here/$name.sh"
[ -f "$script" ] || script="$here/../modules/shared/core/all/.claude/hooks/$name.sh"
[ -f "$script" ] || exit 0
exec bash "$script" "${@:2}"

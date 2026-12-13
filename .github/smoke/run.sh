#!/usr/bin/env bash
# The smoke job's steps for one project, so they also run on a laptop: a new project of the given stacks, the harness applied
# WITH its package installs, then the project's `check` script (green), then the harness applied again (no change).
# Env: APP (an empty folder), STACKS (JSON list items), SRC_DIRS (JSON object items), MODULES (JSON list items), PACKAGE
# (package.json text, may be empty), SCAFFOLD (comma-separated stacks for scaffold.sh).
# Skipped on purpose: the Superpowers, Context7 and Claude Security plugins, which `claude plugin install` puts into the user's account, not the
# project. Nothing else is left out; the Playwright end-to-end tests run on `git push`, not in `check`.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
apply="$here/../../plugins/codebase-harness/tasks/apply.mjs"
answers_extra='"pluginIds":{"superpowers":false,"context7":false,"claude-security":false}'

mkdir -p "$APP" && cd "$APP"
git init -q
if [ -n "${PACKAGE:-}" ]; then echo "$PACKAGE" > package.json; fi
bash "$here/scaffold.sh" "$SCAFFOLD"

echo "::group::Install the harness with every module"
node "$apply" "{\"stacks\":[$STACKS],\"srcDirs\":{${SRC_DIRS:-}},\"modules\":[$MODULES],$answers_extra}"
case "$STACKS" in *node*|*react*|*nextjs*) test -f package.json || { echo "missing package.json"; exit 1; } ;; esac
for f in CLAUDE.md .claude/harness.json .claude/settings.json .claude/hooks/check-all.sh .githooks/pre-commit; do
  test -f "$f" || { echo "missing $f"; exit 1; }
done
echo "::endgroup::"

echo "::group::The check script of the new project"
case "$STACKS" in
  *node*|*react*|*nextjs*) npm run check ;;
  *) .claude/hooks/check-all.sh --force ;;
esac
echo "::endgroup::"

echo "::group::Run it again and expect no change"
git add -A
node "$apply" '{}'
git diff --exit-code
echo "::endgroup::"

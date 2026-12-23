#!/usr/bin/env bash
# Runs the tests the changes affect (pytest-testmon), but only when Python or the pytest/uv config changed since HEAD.
# A thread with no such change never calls `uv run`, so it never builds a .venv (2 GB, 54k files) in a fresh worktree.
# Exit 5 (no tests collected) counts as green.

changed=$(
  {
    git diff --name-only --relative --diff-filter=d HEAD 2>/dev/null
    git ls-files --others --exclude-standard
  } | grep -E '(\.py$|^pyproject\.toml$|^pytest\.ini$|^uv\.lock$)' | head -1
)
[ -z "$changed" ] && exit 0
uv run pytest --testmon
status=$?
[ "$status" -eq 5 ] && exit 0
exit "$status"

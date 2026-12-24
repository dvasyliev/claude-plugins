#!/usr/bin/env bash
# Gives a worktree the harness of the main checkout when git does not track it there (local mode), so the worktree lacks it and the
# hooks would stay off: link-harness.sh <worktree>, from run.sh before session-start.
# Links, not copies, so an update of the main checkout's harness counts in every worktree:
# - each untracked file of .claude/ (rules, settings.local.json, checks, harness.json), but not its screenshots or worktrees;
# - docs/superpowers/ (specs and plans), so they outlive the worktree;
# - CLAUDE.local.md, only when the worktree is outside the main checkout: Claude reads it from the folders above by itself.
# A file the worktree has stays, and git never sees the links.

tree=$(cd "${1:-.}" 2>/dev/null && pwd -P) || exit 0
# Its own harness (tracked, or installed there): nothing to do. Links from an earlier session: only the missing ones are added.
[ -e "$tree/.claude/harness.json" ] && [ ! -L "$tree/.claude/harness.json" ] && exit 0
case $tree in
  # Delta's worktree is a clone with git data of its own.
  */.delta/worktrees/*) main=${tree%%/.delta/worktrees/*} ;;
  *)
    main=$(cd "$tree" && common=$(git rev-parse --git-common-dir 2>/dev/null) && cd "$common/.." && pwd -P) || exit 0
    [ "$(git -C "$tree" rev-parse --show-toplevel 2>/dev/null)" = "$tree" ] || exit 0
    ;;
esac
[ "$main" != "$tree" ] && [ -f "$main/.claude/harness.json" ] || exit 0
# Tracked in the main checkout: this branch is from before the harness, which is not for it.
git -C "$main" ls-files --error-unmatch .claude/harness.json >/dev/null 2>&1 && exit 0

exclude=$(cd "$tree" && git rev-parse --git-path info/exclude) || exit 0
[[ "$exclude" == /* ]] || exclude=$tree/$exclude
linked=

# link <path> [ignore pattern]
link() {
  [ -e "$main/$1" ] && [ ! -e "$tree/$1" ] && [ ! -L "$tree/$1" ] || return 0
  # Hidden from git first, so nothing can commit it.
  if ! git -C "$tree" check-ignore -q "$1"; then
    mkdir -p "$(dirname "$exclude")" && echo "${2:-/$1}" >>"$exclude" || return 0
  fi
  mkdir -p "$(dirname "$tree/$1")" && ln -s "$main/$1" "$tree/$1" && linked=1
}

while IFS= read -r -d '' path; do link "$path" "/.claude/"; done \
  < <(git -C "$main" ls-files -z -o -- .claude ':(exclude).claude/ui-check' ':(exclude).claude/worktrees')
[ -n "$(git -C "$main" ls-files -- docs/superpowers | head -n 1)" ] || link docs/superpowers
[[ "$tree" == "$main"/* ]] || git -C "$main" ls-files --error-unmatch CLAUDE.local.md >/dev/null 2>&1 || link CLAUDE.local.md
[ -z "$linked" ] || echo "Harness: linked from the main checkout $main."
exit 0

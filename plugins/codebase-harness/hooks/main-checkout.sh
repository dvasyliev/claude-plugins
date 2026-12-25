# main_checkout <top folder of a worktree or clone, symlinks resolved>: prints the checkout it was made from, the one with the
# harness; fails when there is none. Sourced by link-harness.sh and session-start.sh.
main_checkout() {
  local tree=$1 main root
  [ "$(git -C "$tree" rev-parse --show-toplevel 2>/dev/null)" = "$tree" ] || return 1
  # A linked worktree shares the main checkout's git data.
  main=$(cd "$tree" && cd "$(git rev-parse --git-common-dir)/.." && pwd -P) || return 1
  if [ "$main" != "$tree" ] && [ -f "$main/.claude/harness.json" ]; then
    echo "$main"
    return
  fi
  # A clone with git data of its own, kept in a folder of the main checkout: the nearest folder above with the same first commit,
  # so another repository that only sits inside the project gets nothing.
  root=$(git -C "$tree" rev-list --max-parents=0 HEAD 2>/dev/null | tail -n 1)
  [ -n "$root" ] || return 1
  main=${tree%/*}
  while [ -n "$main" ]; do
    if [ -e "$main/.git" ] && [ -f "$main/.claude/harness.json" ] && git -C "$main" cat-file -e "$root^{commit}" 2>/dev/null; then
      echo "$main"
      return
    fi
    main=${main%/*}
  done
  return 1
}

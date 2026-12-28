#!/usr/bin/env bash
# Blocks UI changes nobody looked at on their way to the default branch (only
# with the ui-check module): `gh pr merge`, `git merge` while on that branch and
# `git push` to it (work done on it directly), when the merged or pushed commits
# change a file that draws the interface and .claude/ui-check/ of no worktree
# holds an image newer than the last such commit. It checks that a file is
# there, not what it shows.
# Which files draw the interface: by the `ui` of the project's stacks in the
# plugin's modules.json, a file's name (*.tsx, a template, a stylesheet) or its
# text (it uses a UI library), so a new screen needs no setup. `uiPaths` in
# .claude/harness.json (git pathspecs from the top folder) replaces that.
# The commit's author date counts: a rebase keeps it, so it asks for no new
# screenshots; an amend keeps it too, which the rule leaves to Claude.
# Commits already on a default branch, local or remote, do not count, so
# bringing upstream's changes in is free.
# A pull request it cannot look up (gh gives no answer, or its head commit is
# not in this clone) is blocked too, unless it is of a repository that is no
# remote here. Like guard.sh, it catches mistakes and is no sandbox.

set -uo pipefail # Run this file with bash.

input=$(cat)
cmd=$(jq -r '.tool_input.command // empty' <<<"$input")
[[ "$cmd" == *merge* || "$cmd" == *push* ]] || exit 0

harness=${CLAUDE_PROJECT_DIR:-.}/.claude/harness.json
# `names`: pathspecs of files that always count. `codes` and `patterns`: pathspecs of code files, and the text that makes one count.
names=() codes=() patterns=()
while IFS=$'\t' read -r kind spec pattern; do
  case "$kind" in
    name) names+=("$spec") ;;
    code) codes+=("$spec") patterns+=("$pattern") ;;
  esac
done < <(jq -r --slurpfile harness "$harness" '
  $harness[0] as $h
  | if $h.uiPaths then $h.uiPaths[] | "name\t\(.)"
    else [.stacks[$h.stacks // [] | .[]].ui // empty]
      | ([.[].files[]] | unique[] | "name\t\(.)"), (.[].code // empty | .pattern as $p | .files[] | "code\t\(.)\t\($p)") end
' "$(dirname "$0")/../modules.json" 2>/dev/null)
[ $((${#names[@]} + ${#codes[@]})) -gt 0 ] || exit 0
tests=(':(exclude)*.test.*' ':(exclude)*.spec.*' ':(exclude)*_test.*' ':(exclude)*_tests.*'
  ':(exclude)test_*.py' ':(exclude)*/test_*.py' ':(exclude)tests/*' ':(exclude)*/tests/*' ':(exclude)*Tests/*'
  ':(exclude)*src/test/*' ':(exclude)*src/androidTest/*')

dir=$(jq -r '.cwd // empty' <<<"$input")
dir=${dir:-${CLAUDE_PROJECT_DIR:-.}}

# uncommitted <top folder> <pathspec>...: the changed and new files that match.
uncommitted() {
  git -C "$1" -c core.quotePath=false diff --name-only HEAD -- "${@:2}" "${tests[@]}" 2>/dev/null
  git -C "$1" -c core.quotePath=false ls-files -o --exclude-standard -- "${@:2}" "${tests[@]}" 2>/dev/null
}

# check <commit> [push]: exits 2 when its UI changes have no newer screenshot.
# For a push the commits on the local default branch count too: they are what goes out.
committing=
check() {
  local top oid last newest
  top=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null) || return 0
  oid=$(git -C "$top" rev-parse -q --verify "$1^{commit}" 2>/dev/null) || return 0
  local range=("$oid" --not "--remotes=*/$default")
  [ "${2:-}" != push ] && git -C "$top" show-ref -q --verify "refs/heads/$default" && range+=("refs/heads/$default")
  # The UI files these commits change. A code file counts by its text after them or before them (a screen that was deleted).
  local specs=(${names[@]+"${names[@]}"}) i path first trees=("$oid")
  if [ ${#codes[@]} -gt 0 ]; then
    first=$(git -C "$top" rev-list "${range[@]}" 2>/dev/null | tail -n 1)
    [ -n "$first" ] && git -C "$top" rev-parse -q --verify "$first^" >/dev/null && trees+=("$first^")
  fi
  for ((i = 0; i < ${#codes[@]}; i++)); do
    local changed=()
    while IFS= read -r path; do [ -n "$path" ] && changed+=(":(literal)$path"); done \
      < <(git -C "$top" -c core.quotePath=false log --format= --name-only "${range[@]}" -- "${codes[i]}" "${tests[@]}" 2>/dev/null | sort -u)
    [ ${#changed[@]} -gt 0 ] || continue
    while IFS= read -r path; do specs+=(":(literal)${path#*:}"); done \
      < <(git -C "$top" -c core.quotePath=false grep -lE -e "${patterns[i]}" "${trees[@]}" -- "${changed[@]}" 2>/dev/null)
  done
  last=
  [ ${#specs[@]} -gt 0 ] && last=$(git -C "$top" log --format=%at "${range[@]}" -- "${specs[@]}" "${tests[@]}" 2>/dev/null | sort -n | tail -n 1)
  # A commit earlier in the same command does not exist yet: its UI files are still uncommitted, so no screenshot is newer.
  local pending=
  if [ -n "$committing" ]; then
    pending=$(
      [ ${#names[@]} -eq 0 ] || uncommitted "$top" "${names[@]}"
      for ((i = 0; i < ${#codes[@]}; i++)); do
        uncommitted "$top" "${codes[i]}" | while IFS= read -r path; do grep -qE -e "${patterns[i]}" "$top/$path" 2>/dev/null && echo "$path"; done
      done
    )
    [ -n "$pending" ] && last=$(date +%s)
  fi
  [ -n "$last" ] || return 0
  # `$top` too: with the git directory kept apart from the working folder, `worktree list` names only that directory.
  newest=$({ printf '%s\n' "$top"; git -C "$top" worktree list --porcelain | sed -n 's/^worktree //p'; } | while IFS= read -r tree; do
    [ -d "$tree/.claude/ui-check" ] || continue
    # GNU stat, then the BSD one of macOS.
    find "$tree/.claude/ui-check" -type f \( -iname '*.png' -o -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.webp' \) \
      -exec sh -c 'stat -c %Y "$@" 2>/dev/null || stat -f %m "$@"' sh {} +
  done | sort -n | tail -n 1)
  [ -z "$pending" ] && [ "${newest:-0}" -ge "$last" ] && return 0
  {
    echo "Blocked: this changes the UI on $default, and no screenshot in .claude/ui-check/ is newer than the last UI change. Changed:"
    {
      [ ${#specs[@]} -eq 0 ] || git -C "$top" log --format= --name-only "${range[@]}" -- "${specs[@]}" "${tests[@]}"
      [ -z "$pending" ] || echo "$pending"
    } | sort -u | head -n 5 | sed 's/^/  /'
    echo "Take the screenshots and look at them, as .claude/rules/harness/ui-check.md says, then run this again."
    [ -z "$pending" ] || echo "Commit in a command of its own first: the screenshots come after the commit."
  } >&2
  exit 2
}

# The branch the shell is on when the current part runs, and the default one.
where() {
  branch=$(git -C "$dir" symbolic-ref -q --short HEAD 2>/dev/null)
  default=$(git -C "$dir" symbolic-ref -q --short refs/remotes/origin/HEAD 2>/dev/null)
  default=${default#origin/}
  if [ -z "$default" ]; then
    default=main
    git -C "$dir" show-ref -q --verify refs/heads/main || default=master
  fi
}
where

# Without the text of messages; each command of a chain on its own.
scan=$(perl -0777 -pe 's{(\s(?:-[a-z]*m|--message|-b|--body|-t|--subject)[\s=]*)("(?:[^"\\]|\\.)*"|\x27[^\x27]*\x27)}{ }g' <<<"$cmd" 2>/dev/null) || scan=$cmd
parts=${scan//&&/$'\n'}
parts=${parts//||/$'\n'}
parts=${parts//;/$'\n'}
parts=${parts//|/$'\n'}
while IFS= read -r part; do
  part=${part//[\"\'()]/}
  read -ra words <<<"$part"
  # VAR=value in front of the command.
  while [[ ${#words[@]} -gt 0 && "${words[0]}" =~ ^[A-Za-z_][A-Za-z0-9_]*= ]]; do words=("${words[@]:1}"); done
  [ ${#words[@]} -gt 1 ] || continue

  if [ "${words[0]}" = cd ]; then
    to=$(sed -E 's/^[[:space:]]*cd[[:space:]]+//; s/[[:space:]]+$//' <<<"$part")
    to=${to/#\~/$HOME}
    to=$(cd "$dir" 2>/dev/null && cd "$to" 2>/dev/null && pwd) && dir=$to && where

  elif [[ "${words[0]}" == gh && "${words[1]}" == pr && "${words[2]:-}" == merge ]]; then
    pr=() repo=() skip=
    for word in "${words[@]:3}"; do
      case "$skip$word" in
        repo*) repo=(-R "${word}") skip= ;;
        value*) skip= ;;
        -R | --repo) skip=repo ;;
        --repo=*) repo=(-R "${word#*=}") ;;
        -A | --author-email | -F | --body-file | --match-head-commit) skip=value ;;
        -*) ;;
        *) pr=("$word") ;;
      esac
    done
    head=$(cd "$dir" && gh pr view ${pr[@]+"${pr[@]}"} ${repo[@]+"${repo[@]}"} --json headRefOid -q .headRefOid 2>/dev/null </dev/null)
    target=${head:-${pr[0]:-HEAD}}
    # A number or a link is no commit, even when a commit id starts with the same digits.
    if [[ "$target" =~ ^[0-9]+$ || "$target" == *://* ]] || ! git -C "$dir" rev-parse -q --verify "$target^{commit}" >/dev/null 2>&1; then
      of=${repo[1]:-}
      [[ -z "$of" && "${pr[0]:-}" == *://*/pull/* ]] && of=${pr[0]%%/pull/*}
      of=$(sed -E 's#\.git$##; s#.*[/:]([^/:]+/[^/:]+)$#\1#' <<<"$of")
      [ -z "$of" ] || git -C "$dir" remote -v 2>/dev/null | grep -qiE "[/:]${of//./\\.}(\.git)?[[:space:]]" || continue
      {
        echo "Blocked: cannot tell whether this pull request changes the UI."
        if [ -n "$head" ]; then
          echo "Its last commit $head is not in this clone. Run \`git fetch <remote> pull/<number>/head\`, then run this again."
        else
          echo "\`gh pr view\` did not give its last commit. Run it to see why, fix that, then run this again."
        fi
      } >&2
      exit 2
    fi
    check "$target"

  elif [ "${words[0]}" = git ]; then
    words=("${words[@]:1}")
    here=$dir
    while [[ ${#words[@]} -gt 1 && "${words[0]}" == -* ]]; do
      case "${words[0]}" in
        -C) dir=$(cd "$here" && cd "${words[1]}" 2>/dev/null && pwd) || dir=$here; where; words=("${words[@]:2}") ;;
        -c) words=("${words[@]:2}") ;;
        *) words=("${words[@]:1}") ;;
      esac
    done
    if [[ "${words[0]:-}" == switch || "${words[0]:-}" == checkout ]]; then
      for word in "${words[@]:1}"; do
        [[ "$word" == -* ]] && continue
        [[ " ${words[*]} " =~ \ -[bBcC]\  ]] || git -C "$dir" show-ref -q --verify "refs/heads/$word" && branch=$word
        break
      done
    elif [[ "${words[0]:-}" == merge && "$branch" == "$default" ]]; then
      for word in "${words[@]:1}"; do [[ "$word" == -* ]] || check "$word"; done
    elif [ "${words[0]:-}" = commit ]; then
      committing=1
    elif [[ "${words[0]:-}" == push && ! " ${words[*]} " =~ \ (-d|--delete|-n|--dry-run)\  ]]; then
      # The remote, then what to push; with nothing named, the current branch.
      refs=() skip=
      for word in "${words[@]:1}"; do
        if [ -n "$skip" ]; then skip=; continue; fi
        case "$word" in
          -o | --push-option | --receive-pack | --exec) skip=1 ;;
          --all | --branches | --mirror) refs=(remote "$default"); break ;;
          -*) ;;
          *) refs+=("${word#+}") ;;
        esac
      done
      [ ${#refs[@]} -gt 1 ] || refs=(remote HEAD)
      for ref in "${refs[@]:1}"; do
        from=${ref%%:*}
        to=${ref##*:}
        [ "$to" = HEAD ] && to=$branch
        [[ -n "$from" && "${to#refs/heads/}" == "$default" ]] && check "$from" push
      done
    fi
    [ "$dir" = "$here" ] || { dir=$here; where; }
  fi
done <<<"$parts"
exit 0

#!/usr/bin/env bash
# Runs the project checks at the end of every Claude turn, or all of them with the `check` script.

# Go to the project folder; stop if it is not a git repo.
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0
git rev-parse --git-dir >/dev/null 2>&1 || exit 0
force=false
[ "${1:-}" = "--force" ] && force=true

# Do nothing on the retry after a block, or while background subagents are still working.
if ! $force; then
  # A Claude session that a test started: its checks would run the tests, which start the session again, without end.
  [ -n "${PYTEST_CURRENT_TEST:-}${PYTEST_VERSION:-}${VITEST:-}" ] && exit 0
  input=$(cat)
  [ "$(jq -r '.stop_hook_active // false' <<<"$input" 2>/dev/null)" = "true" ] && exit 0
  # In a Claude worktree (.claude/worktrees/<name>/), check that worktree instead of the main checkout.
  cwd=$(jq -r '.cwd // empty' <<<"$input" 2>/dev/null)
  worktrees="${CLAUDE_PROJECT_DIR:-}/.claude/worktrees/"
  if [ -n "${CLAUDE_PROJECT_DIR:-}" ] && [[ "$cwd" == "$worktrees"* ]]; then
    rest=${cwd#"$worktrees"}
    cd "$worktrees${rest%%/*}" || exit 0
  fi
  transcript=$(jq -r '.transcript_path // empty' <<<"$input" 2>/dev/null)
  if [ -f "$transcript" ]; then
    started=$(grep 'Async agent launched' "$transcript" | grep -oE 'agentId: [a-z0-9]+' | cut -d' ' -f2 | sort -u)
    finished=$(grep -oE '<task-id>[a-z0-9]+</task-id>' "$transcript" | sed -E 's/<\/?task-id>//g' | sort -u)
    [ -n "$(comm -23 <(echo "$started") <(echo "$finished") | grep .)" ] && exit 0
  fi
fi

# Run the checks on the Node version the project asks for.
. "$(dirname "$0")/node-version.sh"

# Skip the checks if the code did not change or already passed in this exact state.
watch=(. ":(exclude)*.md")
state=$({
  git rev-parse HEAD
  git diff HEAD -- "${watch[@]}" 2>/dev/null
  git ls-files -z --others --exclude-standard -- "${watch[@]}" | xargs -0 cat 2>/dev/null
  cat "$0"
} | shasum | cut -d' ' -f1)
stamp="$(git rev-parse --git-dir)/checks-green"
if ! $force; then
  [ -z "$(git status --porcelain -- "${watch[@]}")" ] && exit 0
  [ "$(cat "$stamp" 2>/dev/null)" = "$state" ] && exit 0
fi

# One run at a time per worktree. The lock is a symlink to the pid of the run, so it is made and filled in one step; the lock of
# a killed run (no such process, or the pid now belongs to something else) is taken over.
lock="$(git rev-parse --absolute-git-dir)/checks-running"
if ! ln -s "$$" "$lock" 2>/dev/null; then
  if ps -p "$(readlink "$lock")" -o command= 2>/dev/null | grep -q check-all; then
    message="Checks are already running in this worktree; not starting a second run."
    $force && { echo "$message" >&2; exit 1; }
    jq -n --arg m "$message" '{systemMessage: $m}'
    exit 0
  fi
  ln -sfn "$$" "$lock"
fi
trap 'rm -f "$lock"' EXIT

# Each check runs in the background with its output in its own file; the results are read in catalog order afterwards.
# At most 4 run at a time, at low priority, and Vitest gets 4 workers, so several sessions' checks leave the computer usable.
max_checks=4
export VITEST_MAX_WORKERS="${VITEST_MAX_WORKERS:-4}"
tmp=$(mktemp -d) || exit 0
trap 'rm -rf "$tmp" "$lock"' EXIT
count=0
start() {
  local name=$1 i=$count
  shift
  count=$((count + 1))
  # The Bash of macOS (3.2) has no `wait -n`.
  while [ "$(jobs -rp | wc -l)" -ge "$max_checks" ]; do sleep 0.1; done
  printf '%s' "$name" >"$tmp/$i.name"
  (nice -n 10 "$@" >"$tmp/$i.out" 2>&1 </dev/null; echo $? >"$tmp/$i.rc") &
}

# The checks the installed harness modules list in .claude/harness.json.
# One JSON record per line, so a command keeps its backslashes and newlines.
# At the end of a turn a check's `turnCommand` (only the tests the changes affect) runs in place of its full `command`.
while IFS= read -r check; do
  name=$(jq -r '.name' <<<"$check")
  if $force; then
    command=$(jq -r '.command' <<<"$check")
  else
    command=$(jq -r '.turnCommand // .command' <<<"$check")
  fi
  start "$name" bash -c "$command"
done < <(jq -c '.checks[]' .claude/harness.json)
wait

# Collect the errors, in the order of the catalog.
failed=""
names=""
i=0
while [ "$i" -lt "$count" ]; do
  name=$(cat "$tmp/$i.name")
  $force && echo "== $name"
  if [ "$(cat "$tmp/$i.rc" 2>/dev/null || echo 1)" != "0" ]; then
    names+="${names:+, }$name"
    failed+="== $name failed ==
$(tail -15 "$tmp/$i.out")

"
  fi
  i=$((i + 1))
done

# Red: send Claude back to fix, once per set of failing checks; the same set on the next run only
# warns, so a failure Claude cannot fix (another agent's files) does not block every turn.
# Green: remember it, so the same code is not checked again.
red="$(git rev-parse --git-dir)/checks-last-red"
if [ -n "$failed" ]; then
  if ! $force; then
    if [ "$(cat "$red" 2>/dev/null)" = "$names" ]; then
      jq -n --arg m "Checks still red ($names), as on the last run; not blocking again." '{systemMessage: $m}'
      exit 0
    fi
    echo "$names" >"$red"
  fi
  echo "Checks are red. Fix them before finishing:" >&2
  echo "$failed" >&2
  exit 2
fi

rm -f "$red"
echo "$state" >"$stamp"
$force && echo "All checks green."
exit 0

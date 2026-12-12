#!/usr/bin/env bash
# Blocks, before Claude runs a tool:
# - force push and skipping git hooks, in a shell command;
# - git commands that throw away uncommitted work in the whole tree (reset --hard,
#   clean -f, checkout or restore of `.`): other agents may work in the same
#   folder. One file's checkout or restore stays open;
# - invisible characters (zero-width, text-direction overrides, Unicode tags) in
#   what a tool writes or runs: they can hide an instruction or code a person
#   never sees (tasks/hidden-text.mjs looks for the same ones in .claude/);
# - the project's secret env files (.env, .env.local, .env.production, ...):
#   no reading, editing, searching or shell command that names one. Only
#   files ending in .example (.env.example) stay open, so new variables can be
#   added to them. The user edits the secret files.
# Prose is not checked: the text of -m/--message/--title/--body and a heredoc
# body (unless a shell or interpreter reads it) are dropped from the command.

set -uo pipefail # Run this file with bash.

input=$(cat)
cmd=$(jq -r '.tool_input.command // empty' <<<"$input")

deny() { echo "Blocked: $1" >&2; exit 2; }

# The command without its prose. Without perl the whole command is checked.
scan=$(perl -0777 -pe '
  s{^([^\n]*(?<!<)<<(?!<)-?\s*(["\x27]?)(\w+)\2[^\n]*)\n(?:.*?\n)?[ \t]*\3[ \t]*$}{
    my $line = $1; my $all = $&;
    $line =~ /\b(?:ba|z)?sh\b|python|node|ruby|perl|tsx|eval|source/ ? $all : $line }gmse;
  s{(\s(?:-[a-zA-Z]*m|--message|--body|--title)[\s=]*)(?:"(?:[^"\\]|\\.)*"|\x27[^\x27]*\x27)}{$1}g;
' <<<"$cmd" 2>/dev/null) || scan=$cmd

# Rule 1: no force push, it rewrites history on the server. Each command of a
# chain is checked on its own, push must be a whole word and -f is lower-case,
# so a path such as .githooks/pre-push next to `git commit -F` is not one.
parts=${scan//&&/$'\n'}
parts=${parts//||/$'\n'}
parts=${parts//;/$'\n'}
parts=${parts//|/$'\n'}
while IFS= read -r part; do
  [[ "$part" =~ (^|[^A-Za-z0-9_.-])git[[:space:]](.*[[:space:]])?push([[:space:]]|$) ]] \
    && [[ "$part" =~ [[:space:]](--force[^[:space:]]*|-[a-zA-Z]*f[a-zA-Z]*|\+[^[:space:]]+)([[:space:]]|\)|$) ]] \
    && deny "force push. Ask the user."
  # `git commit -n` is --no-verify.
  [[ "$part" =~ (^|[^A-Za-z0-9_.-])git[[:space:]](.*[[:space:]])?commit[[:space:]](.*[[:space:]])?-[a-zA-Z]*n[a-zA-Z]*([[:space:]]|$) ]] \
    && deny "skipping the git hooks is a human decision."
  # Uncommitted work in the whole tree.
  lost="throws away uncommitted work, maybe another agent's. Ask the user, or undo only your own files."
  [[ "$part" =~ (^|[^A-Za-z0-9_.-])git[[:space:]](.*[[:space:]])?reset[[:space:]](.*[[:space:]])?--hard([[:space:]]|$) ]] \
    && deny "git reset --hard $lost"
  [[ "$part" =~ (^|[^A-Za-z0-9_.-])git[[:space:]](.*[[:space:]])?clean[[:space:]](.*[[:space:]])?(-[a-zA-Z]*f[a-zA-Z]*|--force)([[:space:]]|$) ]] \
    && deny "git clean $lost"
  if [[ "$part" =~ (^|[^A-Za-z0-9_.-])git[[:space:]](.*[[:space:]])?(checkout|restore)[[:space:]](.*[[:space:]])?(\.|\./|:/|\*)([[:space:]]|$) ]]; then
    verb=${BASH_REMATCH[3]}
    # `git restore --staged .` only unstages.
    [[ "$verb" == restore && "$part" =~ [[:space:]](--staged|-S)([[:space:]]|$) && ! "$part" =~ [[:space:]](--worktree|-W)([[:space:]]|$) ]] \
      || deny "git $verb of the whole tree $lost"
  fi
done <<<"$parts"

# Rule 2: no skipping git hooks, only a human decides that.
shopt -s nocasematch
[[ "$scan" =~ (--no-verify|(^|[[:space:];\&|])(SKIP_VERIFY=|HUSKY=0)|[[:space:]]-c[[:space:]]*core\.hookspath=) ]] \
  && deny "skipping the git hooks is a human decision."
shopt -u nocasematch

# Rule 3: no secret env file: .env or .env.<anything> (a .env.* glob too),
# except a name ending in .example.
secret() {
  [[ "$1" =~ ^\.env(\..*)?$ && "$1" != *.example ]] \
    && deny "$1 holds secrets; Claude never reads or changes it. Tell the user what to put there; .env.example is open."
}
# A glob such as .e* that can match .env.
secretglob() {
  # shellcheck disable=SC2053
  [[ "$1" == .e*[*?]* && ".env" == $1 ]] && secret ".env"
}

# File tools: the file or folder they work on, and Grep's file filter (.env* counts).
while IFS= read -r path; do
  name=${path##*/}
  secretglob "$name"
  name=${name%%\**}
  [[ -n "$name" ]] && secret "$name"
done < <(jq -r '.tool_input | (.file_path, .notebook_path, .path, .glob) // empty' <<<"$input")

# Shell commands: split into words at every character a file name does not hold
# (spaces, quotes, /, =, >, ...) and check each word whole, without the dots
# that end a sentence (".env.example." in a commit message).
while IFS= read -r word; do
  while [[ "$word" == ?*. ]]; do word=${word%.}; done
  secret "$word"
done < <(tr -c 'A-Za-z0-9_.-' '\n' <<<"$scan")
while IFS= read -r word; do
  secretglob "$word"
done < <(tr -c 'A-Za-z0-9_.*?-' '\n' <<<"$scan")

# Rule 4: no invisible characters in what is written or run. The zero-width
# joiner (U+200D) stays open: emoji use it. Without perl this is not checked.
hidden=$(jq -r '.tool_input | (.content, .new_string, .new_source, (.edits[]?.new_string), .command) // empty' <<<"$input" |
  perl -CS -ne 'if (/([\x{200B}\x{200C}\x{200E}\x{200F}\x{202A}-\x{202E}\x{2060}-\x{2064}\x{2066}-\x{2069}\x{FEFF}\x{E0000}-\x{E007F}])/) { printf "U+%04X", ord $1; exit }' 2>/dev/null)
[[ -n "$hidden" ]] \
  && deny "an invisible character ($hidden) in the text: it can hide an instruction or code. Write it as an escape (\\u200B) if the code needs one."

exit 0

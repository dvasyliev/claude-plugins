#!/usr/bin/env bash
# Blocks Claude's `git commit` when the files it takes bring new copied code: the project's .claude/checks/dupes.sh finds it.
# Only the commit's own files count (staged, added in the same command, or named after `git commit`): other agents may
# have changes in the same folder.
# A copy that is right goes through only with the user's yes: DUPES_OK=1 in front of the command makes Claude Code ask them.
# When the check cannot run (no network for npx), the commit goes through: this is a help, not a lock.
set -uo pipefail

input=$(cat)
cmd=$(jq -r '.tool_input.command // empty' <<<"$input")
[[ "$cmd" == *git*commit* ]] || exit 0
start=$(jq -r '.cwd // empty' <<<"$input")

# One line per fact: `ok`, `commit <folder>`, `staged` (the commit takes what is staged), `path <file or folder>`.
facts=$(START="${start:-$CLAUDE_PROJECT_DIR}" perl -0777 -ne '
  use File::Spec;
  s{^([^\n]*(?<!<)<<(?!<)-?\s*(["\x27]?)(\w+)\2[^\n]*)\n(?:.*?\n)?[ \t]*\3[ \t]*$}{$1}gms;
  s/\\\n/ /g;
  my $dir = $ENV{START};
  my @parts = ([]);
  # Spaces and redirections are skipped; what separates commands starts a new one; the rest are words.
  while (/\G(?:[ \t]+|<<-?[ \t]*["\x27]?\w+["\x27]?|\d?(?:>>?|<)(?:&\d|[ \t]*[^\s;|&()<>]+)?|(&&|\|\||[;|&\n()])|((?:"(?:[^"\\]|\\.)*"|\x27[^\x27]*\x27|\\.|[^\s;|&()<>"\x27\\])+)|(.))/gs) {
    if (defined $1) { push @parts, [] }
    elsif (defined $2) {
      my $word = $2;
      $word =~ s/"((?:[^"\\]|\\.)*)"|\x27([^\x27]*)\x27|\\(.)/defined $1 ? $1 : defined $2 ? $2 : $3/ges;
      push @{$parts[-1]}, $word;
    }
  }
  my $in = sub { my ($from, $to) = @_; $to =~ s/^~(?=\/|$)/$ENV{HOME}/; File::Spec->rel2abs($to, $from) };
  my (@out, @added);
  for (@parts) {
    my @w = @$_;
    my $ok = 0;
    while (@w && $w[0] =~ /^\w+=/) { $ok = 1 if $w[0] eq "DUPES_OK=1"; shift @w }
    next unless @w;
    if ($w[0] eq "cd") { $dir = $in->($dir, $w[1]) if defined $w[1]; next }
    next unless shift(@w) eq "git";
    my $at = $dir;
    while (@w && $w[0] =~ /^-/) {
      my $flag = shift @w;
      if ($flag eq "-C") { $at = $in->($at, shift(@w) // ".") } elsif ($flag eq "-c") { shift @w }
    }
    my $sub = shift(@w) // "";
    next unless $sub eq "add" || $sub eq "commit";
    my ($all, $rest, @paths) = (0, 0);
    while (@w) {
      my $word = shift @w;
      if ($rest || $word !~ /^-/) { push @paths, $in->($at, $word) }
      elsif ($word eq "--") { $rest = 1 }
      elsif ($word eq "--all" || $word eq "--update" || $word =~ /^-[a-zA-Z]*[Aau]/ && !($sub eq "commit" && $word =~ /^-[a-zA-Z]*u/)) { $all = 1; shift @w if $word =~ /^-[a-zA-Z]*m$/ }
      elsif ($sub eq "commit" && $word =~ /^(-[a-zA-Z]*[mFCct]|--message|--file|--author|--date|--template|--reuse-message|--reedit-message|--fixup|--squash|--trailer)$/) { shift @w }
    }
    if ($sub eq "add") { push @added, $all && !@paths ? "path :/" : map { "path $_" } @paths; next }
    push @out, "ok" if $ok;
    push @out, "commit $at", @paths ? map({ "path $_" } @paths) : ("staged", @added, $all ? "path :/" : ());
  }
  print "$_\n" for @out;
' <<<"$cmd" 2>/dev/null)

top='' ok='' staged='' paths=()
while read -r kind value; do
  case "$kind" in
    ok) ok=1 ;;
    commit) top=$(git -C "$value" rev-parse --show-toplevel 2>/dev/null) ;;
    staged) staged=1 ;;
    path) paths+=("$value") ;;
  esac
done <<<"$facts"

# The commit may be in another project than the session's: its own harness decides.
[ -n "$top" ] && [ -f "$top/.claude/checks/dupes.sh" ] || exit 0
jq -e '(.modules // [] | index("dupes")) and ((.skipChecks // []) | index("dupes") | not)' "$top/.claude/harness.json" >/dev/null 2>&1 || exit 0

files=()
while IFS= read -r file; do [ -n "$file" ] && files+=("$file"); done < <(
  cd "$top" || exit
  git() { command git -c core.quotePath=false "$@"; }
  [ -z "$staged" ] || git diff --cached --name-only
  [ ${#paths[@]} -eq 0 ] || for path in "${paths[@]}"; do
    git diff HEAD --name-only -- "$path"
    git ls-files --others --exclude-standard -- "$path"
  done 2>/dev/null
)
[ ${#files[@]} -gt 0 ] || exit 0

found=$(cd "$top" && bash .claude/checks/dupes.sh "${files[@]}" 2>/dev/null)
[ $? -eq 1 ] || exit 0

if [ -n "$ok" ]; then
  jq -n --arg reason "Commit with copied code? $found" \
    '{hookSpecificOutput: {hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: $reason}}'
  exit 0
fi
{
  echo "Blocked: this commit brings copied code. $found"
  echo "Move the shared part to one place and use it in both. When the copy is right as it is, tell the user why, then run the same command with DUPES_OK=1 in front of \`git commit\`: they are asked to allow it."
} >&2
exit 2

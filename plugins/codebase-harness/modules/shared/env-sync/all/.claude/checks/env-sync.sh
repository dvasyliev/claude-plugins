#!/usr/bin/env bash
# Fails when the env files and the code disagree on which variables exist:
# - .env.example sets the same variables as the local env file (.env.local, else .env);
# - every variable the code reads is in .env.example, unless the project sets it itself
#   (in a package.json script, `process.env.NAME = ...`, or a `NAME:` key in a *.config.* file).
# The code read is that of the srcDirs in .claude/harness.json (the whole project without them).
# .harness-env-sync-ignore (one entry per line, # for comments): a path pattern is never read;
# `$NAME` is a variable no env file needs (one only tests or the system set).
# Reads only the variable names, never their values.
set -uo pipefail

example=.env.example
local_file=""
for f in .env.local .env; do
  if [ -f "$f" ]; then local_file=$f; break; fi
done

# Variables the tools set themselves; the code may read them without listing them.
builtin='^(NODE_ENV|CI|PORT|HOME|PATH|USER|LOGNAME|SHELL|TMPDIR|LANG|PWD|TZ|NEXT_RUNTIME|NEXT_PHASE|MODE|DEV|PROD|SSR|BASE_URL|VITEST|VERCEL_.*|CLAUDE_.*|npm_.*)$'

names() { perl -ne 'print "$1\n" if /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/' "$1"; }

src_dirs=()
if [ -f .claude/harness.json ]; then
  while IFS= read -r d; do src_dirs+=("$d"); done < <(
    perl -MJSON::PP -0777 -ne 'my $j = eval { decode_json($_) } || {}; my $s = $j->{srcDirs} || {}; print "$_\n" for map { @$_ } values %$s' .claude/harness.json | sort -u
  )
fi
ignored=()
skipped_vars=()
if [ -f .harness-env-sync-ignore ]; then
  while IFS= read -r p; do
    case $p in
      \$*) skipped_vars+=("${p#\$}") ;;
      *) ignored+=(":!$p") ;;
    esac
  done < <(perl -ne 's/#.*//; s/^\s+|\s+$//g; print "$_\n" if length' .harness-env-sync-ignore)
fi

source_files() {
  set -- "$@" ${ignored[@]+"${ignored[@]}"}
  git ls-files -co --exclude-standard -z -- "$@"
}

# The files of these patterns inside the srcDirs.
src_files() {
  if [ ${#src_dirs[@]} -eq 0 ]; then source_files "$@"; return; fi
  local specs=() p d
  for p in "$@"; do for d in "${src_dirs[@]}"; do specs+=(":(glob)$d/**/$p"); done; done
  source_files "${specs[@]}"
}

read_names() {
  src_files '*.js' '*.jsx' '*.mjs' '*.cjs' '*.ts' '*.tsx' '*.mts' '*.cts' '*.py' |
    xargs -0 perl -0777 -ne '
      my $c = $_;
      print "$1\n" while $c =~ /process\.env\.([A-Za-z_]\w*)/g;
      print "$1\n" while $c =~ /process\.env\[\s*["\x27]([A-Za-z_]\w*)["\x27]\s*\]/g;
      print "$1\n" while $c =~ /import\.meta\.env\.([A-Za-z_]\w*)/g;
      print "$1\n" while $c =~ /os\.(?:environ\.get|getenv)\(\s*["\x27]([A-Za-z_]\w*)/g;
      print "$1\n" while $c =~ /os\.environ\[\s*["\x27]([A-Za-z_]\w*)/g;
      while ($c =~ /\{([^{}]*)\}\s*=\s*process\.env\b/g) {
        # `NAME: _x` drops the variable (to pass the rest on), it does not read it.
        for my $part (split /,/, $1) { print "$1\n" if $part =~ /^\s*([A-Za-z_]\w*)/ && $part !~ /:\s*_/ }
      }' 2>/dev/null |
    grep -Ev "$builtin" | sort -u
}

# Variables the project sets for itself, so no env file needs them.
set_by_project() {
  {
    [ -f package.json ] && perl -ne 'print "$1\n" while /(?:^|[\s"])([A-Z_][A-Z0-9_]*)=/g' package.json
    source_files '*.js' '*.mjs' '*.cjs' '*.ts' '*.mts' '*.cts' '*.py' |
      xargs -0 perl -ne 'print "$1\n" while /process\.env\.([A-Za-z_]\w*)\s*=[^=]/g; print "$1\n" while /os\.environ\[\s*["\x27]([A-Za-z_]\w*)["\x27]\s*\]\s*=[^=]/g' 2>/dev/null
    source_files '*.config.*' |
      xargs -0 perl -ne 'print "$1\n" while /\b([A-Z][A-Z0-9_]*)\s*:/g' 2>/dev/null
    printf '%s\n' ${skipped_vars[@]+"${skipped_vars[@]}"}
  } | sort -u
}

reads=$(comm -23 <(read_names) <(set_by_project))
if [ ! -f "$example" ]; then
  if [ -z "$local_file" ] && [ -z "$reads" ]; then exit 0; fi
  echo "$example is missing: list there every variable of the local env file, without values."
  exit 1
fi

status=0
listed=$(names "$example")
if [ -n "$local_file" ]; then
  local_names=$(names "$local_file")
  for name in $(comm -23 <(sort -u <<<"$local_names") <(sort -u <<<"$listed")); do
    echo "$local_file has $name, which $example lacks: add it there."
    status=1
  done
  for name in $(comm -13 <(sort -u <<<"$local_names") <(sort -u <<<"$listed")); do
    echo "$example has $name, which $local_file lacks: add it there, or remove it from $example."
    status=1
  done
fi
for name in $(comm -23 <(echo "$reads") <(sort -u <<<"$listed")); do
  echo "The code reads $name, which $example lacks: add it there and to $local_file."
  status=1
done
exit $status

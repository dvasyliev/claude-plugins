#!/usr/bin/env bash
# Tells Claude the project state when a session starts.
input=$(cat)
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

echo "Project state at session start:"

# A new worktree or clone of the main checkout lacks the gitignored files: copy them from the main
# checkout, each only when it is missing. Packages and pytest-testmon's data (which tests the code affects) fit only the same lock
# file. Not .venv: its scripts and its link to the project hold absolute paths, so it would run the main checkout's code.
copy_to_worktree() {
  local tree cwd main tmp lock copied=""
  tree=$(pwd -P)
  cwd=$(jq -r '.cwd // empty' <<<"$input" 2>/dev/null)
  [[ "$cwd" == "$PWD"/.claude/worktrees/* ]] && tree=$(git -C "$cwd" rev-parse --show-toplevel 2>/dev/null)
  . "$(dirname "${BASH_SOURCE[0]}")/main-checkout.sh"
  main=$(main_checkout "$tree") || return
  # Copied next to the git data first, then moved, so a stopped copy never looks like a finished one.
  tmp=$(mktemp -d "$(git -C "$tree" rev-parse --absolute-git-dir)/copy.XXXXXX") || return
  if [ -f "$main/.env.local" ] && [ ! -e "$tree/.env.local" ]; then
    cp -p "$main/.env.local" "$tmp/" && mv "$tmp/.env.local" "$tree/" && copied+=", .env.local"
  fi
  # Android: sdk.dir, without which Gradle does not build.
  if [ -f "$main/local.properties" ] && [ ! -e "$tree/local.properties" ]; then
    cp -p "$main/local.properties" "$tmp/" && mv "$tmp/local.properties" "$tree/" && copied+=", local.properties"
  fi
  for lock in package-lock.json pnpm-lock.yaml yarn.lock bun.lock; do
    [ -d "$main/node_modules" ] && [ ! -e "$tree/node_modules" ] && cmp -s "$main/$lock" "$tree/$lock" || continue
    # A copy-on-write clone (macOS, then Linux), which takes no disk space; a plain copy where the disk has none.
    { cp -cR "$main/node_modules" "$tmp/" || { rm -rf "$tmp/node_modules"; cp -R --reflink=auto "$main/node_modules" "$tmp/"; }; } 2>/dev/null &&
      mv "$tmp/node_modules" "$tree/" && copied+=", node_modules"
  done
  if [ -f "$main/.testmondata" ] && [ ! -e "$tree/.testmondata" ] && cmp -s "$main/uv.lock" "$tree/uv.lock"; then
    # Through sqlite3, because a test run may be writing to it.
    sqlite3 "$main/.testmondata" ".backup '$tmp/data'" 2>/dev/null && mv "$tmp/data" "$tree/.testmondata" && copied+=", .testmondata"
  fi
  rm -rf "$tmp"
  [ -n "$copied" ] && echo "- Copied from the main checkout: ${copied#, }."
}
copy_to_worktree

# The dev server port: the `port` in .claude/harness.json (PORT if set); none without a dev server.
port=$(jq -r '.port // empty' .claude/harness.json 2>/dev/null)
[ -n "$port" ] && port=${PORT:-$port}

# Warn if packages are not installed.
installed=true
if [ -f package.json ] && [ ! -d node_modules ]; then
  echo "- WARNING: dependencies are not installed. Install them first."
  installed=false
fi
if [ -f pyproject.toml ] && [ ! -d .venv ]; then
  echo "- WARNING: Python dependencies are not installed (uv sync)."
  installed=false
fi
$installed && { [ -f package.json ] || [ -f pyproject.toml ]; } && echo "- Dependencies: installed."

# The hooks run their checks on the Node version the project asks for; say which, or warn when it is not installed.
node_path=$(node --version 2>/dev/null)
. "$(dirname "$0")/../modules/shared/core/all/.claude/hooks/node-version.sh"
if [ -n "$node_switched" ]; then
  echo "- Node: the hooks and checks run on $(node --version) from $node_switched; node on PATH is $node_path, so run tools in Bash as PATH=\"$node_switched:\$PATH\" <command>."
elif [ -n "$node_wanted" ] && [ -n "$node_path" ]; then
  case "${node_path#v}." in "$node_wanted."*) ;; *)
    echo "- WARNING: node on PATH is $node_path, the project asks for $node_wanted ($node_file), which nvm or fnm does not have. Hooks and checks run on $node_path."
  esac
fi

# Warn if a dev server already runs, so Claude does not start a second one.
if [ -n "$port" ]; then
  if nc -z localhost "$port" >/dev/null 2>&1; then
    echo "- WARNING: a dev server is already running on port $port. Do not start another one."
  else
    echo "- Dev server: port $port is free."
  fi
fi

# A stack in a folder has its own dev server port (`stackPorts` in .claude/harness.json); PORT overrides only the root port.
jq -r '(.stackFolders // {}) as $f | (.stackPorts // {}) | to_entries[] | "\(.key) \($f[.key] // ".") \(.value)"' .claude/harness.json 2>/dev/null | while read -r stack folder stackport; do
  if nc -z localhost "$stackport" >/dev/null 2>&1; then state=running; else state="not running"; fi
  echo "- $stack dev server ($folder): port $stackport, $state."
done

# In `user` scope the harness skills live in ~/.claude/skills: name the ones this machine lacks.
if [ "$(jq -r '.skillsScope // empty' .claude/harness.json 2>/dev/null)" = user ]; then
  missing=$(jq -r '.skills[]?' .claude/harness.json | while read -r skill; do [ -d "$HOME/.claude/skills/$skill" ] || echo "$skill"; done | paste -sd, - | sed 's/,/, /g')
  [ -n "$missing" ] && echo "- WARNING: harness skills missing on this machine: $missing; run /codebase-harness:update."
fi

# Count uncommitted changes, so Claude does not overwrite them.
changed=$(git status --porcelain 2>/dev/null | wc -l | tr -d ' ')
echo "- Uncommitted files: $changed. Do not discard or overwrite them."

exit 0

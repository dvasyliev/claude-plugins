#!/usr/bin/env bash
# Formats one .rs file in place: rustfmt-file.sh <file>.
# The file goes to rustfmt on stdin, because `rustfmt <file>` also formats every module the file declares, and `cargo fmt` the
# whole package. Run from the file's folder, so rustfmt finds the project's rustfmt.toml.
set -euo pipefail

file=$1
cd "$(dirname "$file")"
file=$PWD/$(basename "$file")

# rustfmt on its own does not read Cargo.toml: take the edition from the nearest one that names it (a workspace member may
# leave it to the workspace's).
edition=2015
dir=$PWD
while [ "$dir" != / ]; do
  found=$(sed -nE 's/^[[:space:]]*edition[[:space:]]*=[[:space:]]*"([0-9]+)".*/\1/p' "$dir/Cargo.toml" 2>/dev/null | head -n 1 || true)
  [ -n "$found" ] && edition=$found && break
  dir=$(dirname "$dir")
done

out=$(mktemp)
trap 'rm -f "$out"' EXIT
rustfmt --edition "$edition" <"$file" >"$out"
cmp -s "$out" "$file" || cat "$out" >"$file"

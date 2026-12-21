#!/usr/bin/env sh
# Starts the site the end-to-end tests run on: `next build`, then `next start`.
# Usage: sh tests/build-site.sh <port> [VARIABLE...]
#
# The build is skipped when nothing it reads changed since the last one: the
# files in this folder as they are on disk (untracked ones too, not ignored
# ones), the .env* files, the NEXT_* environment variables and the variables
# named after the port. Test files (*.spec.*, *.test.*) are left out, so a run
# after a change to the tests alone reuses the build. The key of the last build
# is kept in <dist dir>/e2e-build-key. Without git there is no key, and it builds.
set -e
port=$1
shift
dist=${NEXT_DIST_DIR:-.next}
if [ -f pnpm-lock.yaml ]; then run="pnpm exec"; else run=npx; fi

# The id of what the build reads. The real index stays as it is.
key() {
	index=$(mktemp) || return 1
	# A copy of the index lets git skip the files it already knows; with none, git starts an empty one.
	cp "$(git rev-parse --git-path index)" "$index" 2>/dev/null || rm -f "$index"
	prefix=$(git rev-parse --show-prefix 2>/dev/null)
	tree=$(GIT_INDEX_FILE=$index git add -A . >/dev/null 2>&1 &&
		GIT_INDEX_FILE=$index git rm -r -q --cached --ignore-unmatch -- ':(glob)**/*.spec.*' ':(glob)**/*.test.*' >/dev/null 2>&1 &&
		GIT_INDEX_FILE=$index git write-tree ${prefix:+--prefix="$prefix"})
	status=$?
	rm -f "$index"
	[ $status -eq 0 ] && [ -n "$tree" ] || return 1
	{
		echo "$tree"
		for f in .env*; do [ -f "$f" ] && echo "$f $(git hash-object "$f")"; done
		env | grep '^NEXT_' | sort
		for v in "$@"; do echo "$v=$(printenv "$v")"; done
	} | git hash-object --stdin
}

new=$(key "$@") || new=
if [ -n "$new" ] && [ -f "$dist/BUILD_ID" ] && [ "$(cat "$dist/e2e-build-key" 2>/dev/null)" = "$new" ]; then
	echo "build-site: nothing the build reads changed; reusing $dist" >&2
	# What the server cached from data during the last run goes, so this run starts from the build alone.
	rm -rf "$dist/cache/fetch-cache"
else
	rm -f "$dist/e2e-build-key"
	$run next build
	[ -n "$new" ] && echo "$new" >"$dist/e2e-build-key"
fi
exec $run next start -p "$port"

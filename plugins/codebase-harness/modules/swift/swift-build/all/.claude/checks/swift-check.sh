#!/usr/bin/env bash
# Builds or tests the Swift code: swift-check.sh build|test [options of swift or xcodebuild].
# A Swift package runs `swift build` or `swift test`; an Xcode project or workspace (also one XcodeGen writes from project.yml)
# runs xcodebuild on an iPhone simulator. SWIFT_SCHEME and SWIFT_DESTINATION (the "env" of .claude/settings*.json) replace the
# scheme and the destination found here.
# At most SWIFT_BUILD_JOBS (4) compile jobs, at low priority, and one test simulator, so the computer stays usable.
set -uo pipefail

action=${1:?usage: swift-check.sh build|test}
shift
jobs=${SWIFT_BUILD_JOBS:-4}
die() { echo "swift-check: $*" >&2; exit 1; }

# XcodeGen: the project is written again from its spec, so added and removed files count. Only when git does not track it.
if [ -f project.yml ] && grep -q '^targets:' project.yml && [ -z "$(git ls-files -- '*.xcodeproj/project.pbxproj' 2>/dev/null)" ]; then
  command -v xcodegen >/dev/null || die "project.yml needs XcodeGen: brew install xcodegen"
  spec=project.yml
  [ -f project.local.yml ] && spec=project.local.yml
  out=$(xcodegen generate --spec "$spec" --use-cache 2>&1) || die "$out"
fi

shopt -s nullglob
workspaces=(*.xcworkspace)
projects=(*.xcodeproj)
if [ ${#workspaces[@]} -gt 0 ]; then
  container=(-workspace "${workspaces[0]}")
  name=${workspaces[0]%.xcworkspace}
elif [ ${#projects[@]} -gt 0 ]; then
  container=(-project "${projects[0]}")
  name=${projects[0]%.xcodeproj}
elif [ -f Package.swift ]; then
  container=()
else
  die "no Package.swift, *.xcodeproj or *.xcworkspace here"
fi

if [ ${#container[@]} -eq 0 ]; then
  run=(swift "$action" -j "$jobs")
  [ "$action" = build ] && run+=(--build-tests)
else
  destination=${SWIFT_DESTINATION:-}
  if [ -z "$destination" ]; then
    # The first iPhone of the newest iOS runtime installed.
    udid=$(xcrun simctl list devices available -j | jq -r '[.devices | to_entries[] | select(.key | test("SimRuntime\\.iOS-"))
      | {version: [.key | scan("[0-9]+") | tonumber], udid: (first(.value[] | select(.name | startswith("iPhone"))) | .udid)}]
      | sort_by(.version) | last | .udid // empty')
    [ -n "$udid" ] || die "no iPhone simulator. Install one: xcodebuild -downloadPlatform iOS"
    destination="id=$udid"
  fi
  # Signed ad hoc (no certificate): unsigned, a simulator app has no Keychain access.
  run=(xcodebuild "${container[@]}" -scheme "${SWIFT_SCHEME:-$name}" -destination "$destination" -quiet -jobs "$jobs" -parallel-testing-enabled NO CODE_SIGN_IDENTITY=- "$action")
fi

run=(nice -n 10 "${run[@]}" "$@")
log=$(mktemp)
trap 'rm -f "$log"' EXIT
# One build at a time: the build and test checks run together and share the build folder.
command -v lockf >/dev/null && run=(lockf -k "$(git rev-parse --absolute-git-dir 2>/dev/null || echo "${TMPDIR:-/tmp}")/swift-check.lock" "${run[@]}")
"${run[@]}" >"$log" 2>&1
status=$?
if [ "$status" -ne 0 ]; then
  # The hook shows the last lines only: the errors, not the whole build log.
  grep -E 'error:|✘|Failing tests:|TEST FAILED|BUILD FAILED' "$log" | sort -u | head -n 14 | grep . || tail -n 14 "$log"
fi
exit "$status"

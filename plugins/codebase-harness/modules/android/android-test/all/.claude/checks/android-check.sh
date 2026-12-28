#!/usr/bin/env bash
# Compiles, lints or tests the Android code: android-check.sh build|lint|test [options of gradlew].
# ANDROID_BUILD_TASKS, ANDROID_LINT_TASKS and ANDROID_TEST_TASKS (the "env" of .claude/settings*.json) replace the Gradle tasks
# below, for a project with product flavors (testFreeDebugUnitTest) or modules without Android.
# At most ANDROID_BUILD_JOBS (4) Gradle workers, at low priority, so the computer stays usable.
set -uo pipefail

action=${1:?usage: android-check.sh build|lint|test}
shift
case "$action" in
  build) tasks=${ANDROID_BUILD_TASKS:-compileDebugUnitTestKotlin} ;;
  lint) tasks=${ANDROID_LINT_TASKS:-lintDebug} ;;
  test) tasks=${ANDROID_TEST_TASKS:-testDebugUnitTest} ;;
  *) echo "usage: android-check.sh build|lint|test" >&2; exit 2 ;;
esac
[ -f gradlew ] || { echo "android-check: no ./gradlew here" >&2; exit 1; }

read -ra tasks <<<"$tasks"
run=(bash ./gradlew "${tasks[@]}" --console=plain --max-workers="${ANDROID_BUILD_JOBS:-4}" --priority=low "$@")
log=$(mktemp)
trap 'rm -f "$log"' EXIT
# One build at a time: the checks run together and share the build folders.
command -v lockf >/dev/null && run=(lockf -k "$(git rev-parse --absolute-git-dir 2>/dev/null || echo "${TMPDIR:-/tmp}")/android-check.lock" "${run[@]}")
"${run[@]}" >"$log" 2>&1
status=$?
if [ "$status" -ne 0 ]; then
  # The hook shows the last lines only: the errors, not the whole build log.
  grep -E '^e: |error:|Error:| FAILED$|^ +[A-Za-z.]+(Error|Exception)|What went wrong|^> ' "$log" | grep -vE '^> (Task |Run with|Get more)' | awk '!seen[$0]++' | head -n 14 | grep . || tail -n 14 "$log"
fi
exit "$status"

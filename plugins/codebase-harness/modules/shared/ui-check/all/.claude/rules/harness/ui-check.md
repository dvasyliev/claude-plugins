<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# UI check

A change to what the user sees is not done until you have looked at it on a screenshot, whether it goes through a pull request, a branch or straight to `main`. Tests that pass do not replace this.

1. Commit the UI code first: the hook compares the screenshots with the date of the last commit that changed a UI file. After any later UI change, `git commit --amend` included (it keeps the old date, so the hook cannot tell), take the affected screenshots again.
2. Take one screenshot of each state named on an `- expect:` line of the plan (without a plan: each state the change touches), in the light and the dark theme when the app has both, and one of the nearest existing screen or element of the same kind, to compare with.
3. Save them as image files in `.claude/ui-check/<feature>/` (git ignores it). Make them small before you open them: about 800 px wide (`sips -Z 800 <file>` on macOS).
4. Open each one and look: spacing, alignment, colours, cut-off text, a missing or doubled element, wrong sample data. Compare it with the existing screen. Fix what is wrong and take it again.
5. In the final report show 2–4 of them, the ones that show the change best, and say what you compared. In the pull request's description write which states and themes you looked at.

Only test data on the screen: never the user's real account, messages or files. Start a desktop app with a temporary home or data folder, or in its demo mode.

The plugin's `ui-check.sh` hook blocks `gh pr merge`, `git merge` into the default branch and `git push` of it, when the merged or pushed commits change a file that draws the interface (a component, a template, a stylesheet, code that uses a UI library; or the ones in `uiPaths` of `.claude/harness.json`, when it is set) and no image in `.claude/ui-check/` is newer. It also blocks a `gh pr merge` whose pull request it cannot look up, and says what to do. It only checks that a file is there; looking at it is your job. Never create or `touch` an image to get past it.

## How to take them

- **Web:** the `playwright-cli` skill on the running dev server, as `browser-check.md` says when the project has it; save with `--filename`.
- **Desktop:** the app's own screenshot or test-render mode first. Without one, start the app off screen or hidden with its own option, never in front of the user's windows, give the focus back if it takes it, run one copy at a time, and quit it when done. When it cannot stay off screen, ask the user before starting it. A screen capture (`screencapture` on macOS) does not work while the screen is locked; rendering inside the app does.
- **iOS:** boot a simulator (`xcrun simctl boot <udid>`, without opening the Simulator window), build for it, `xcrun simctl install booted <App.app>`, `xcrun simctl launch booted <bundle id>` with the app's sample-data launch arguments; then `xcrun simctl io booted screenshot <file>`; the theme with `xcrun simctl ui booted appearance dark`.
- **Android:** with an emulator or a device connected (`adb devices`; start an emulator with `-no-window`), `./gradlew installDebug`, `adb shell am start -n <package>/<activity>`; then `adb exec-out screencap -p > <file>`; the theme with `adb shell cmd uimode night yes`.

When the app needs extra code to render itself and that code does not belong in the project (someone else's repository), keep it as a patch, `.claude/ui-check/render.patch` in the main checkout: apply it in a temporary copy of the repository, take the screenshots there, delete the copy, and never commit it. Update the patch when it no longer applies.

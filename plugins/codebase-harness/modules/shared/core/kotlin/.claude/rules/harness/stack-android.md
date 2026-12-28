<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Stack: Android (Kotlin)

- **Install:** nothing; Gradle fetches packages when it builds. It needs `ANDROID_HOME`, or `sdk.dir` in the gitignored `local.properties`
- **One test:** with `android-test`, `ANDROID_TEST_TASKS=:<module>:testDebugUnitTest bash .claude/checks/android-check.sh test --tests '<class>'` (without the module, a module that has no such class fails)
- **Lint rules:** `.editorconfig` for ktlint, the `lint` block of the module's `build.gradle.kts` and `lint.xml` for Android lint
- **Version:** `versionName` in the app module's `build.gradle.kts`
- **License:** only the `LICENSE` file

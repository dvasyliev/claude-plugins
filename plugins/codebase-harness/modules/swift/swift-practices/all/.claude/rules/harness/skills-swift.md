---
paths:
  - "**/*.swift"
  - "**/project.yml"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Skills (Swift)

Invoke each skill before writing the code it covers:

- `swiftui-pro`: any new or changed SwiftUI view.
- `swift-concurrency-pro`: `async`/`await`, actors, tasks, `Sendable`.
- `swift-testing-pro`: any new or changed test.
- `swiftdata-pro`: SwiftData models and queries.

Where a skill and the project disagree, the project wins: its deployment target, language mode, architecture, names and test framework. Do not move code to a newer API or add a package a skill names unless asked.

# Xcode project

- Never edit `project.pbxproj` by hand. With XcodeGen, change `project.yml`; without it, ask the user to add the file or setting in Xcode (folders Xcode syncs need no edit).
- Do not change signing, the team, entitlements, bundle ids or version numbers unless asked. Never read out or commit certificates, `*.p8`, `*.p12`, provisioning profiles or a gitignored `*.xcconfig`.

# Builds

Build and test with `bash .claude/checks/swift-check.sh build|test` (extra options follow, such as `-only-testing:<target>/<suite>`): it limits the compile jobs and runs at low priority. Give any other `swift` or `xcodebuild` build the same limit (`-j 4`, `-jobs 4`) and start it with `nice -n 10`.

# Data and safety

- Sign-ins and tokens live in the Keychain, never in `UserDefaults` or a plain file. Nothing inside the app binary is secret: no service keys in it.
- A temporary failure (offline, timeout, a server error) never signs the user out or deletes tokens, queued work or cached data.
- A debug-only shortcut (sample data, a skipped check) stays behind `#if DEBUG`.
- Do not silence a concurrency error with `@unchecked Sendable` or `nonisolated(unsafe)` without saying why it is safe.
- A build or test that could not run (no simulator, no signing) is reported as not run, never as passed.

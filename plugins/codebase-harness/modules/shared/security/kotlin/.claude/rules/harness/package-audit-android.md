---
paths:
  - "**/*.gradle.kts"
  - "**/libs.versions.toml"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Package audit (Android)

Before a push and in CI, `.githooks/pre-push.d/audit-packages-android` fails when a package in a `gradle.lockfile` has a known vulnerability (`osv-scanner`). Only locked versions can be checked: without Gradle dependency locking the step says so and passes. Turning locking on is the user's choice (the lock files change with every package change, `./gradlew dependencies --write-locks`). When it fails:

- Update the package to the version that fixes it and write the lock files again.
- With no fixed version yet, or a package only a build tool uses: tell the user which package, what the vulnerability lets an attacker do, and whether the app ships it. Ignore it only when the user agrees, with an `[[IgnoredVulns]]` entry (`id`, `reason`) in `osv-scanner.toml` at the root.

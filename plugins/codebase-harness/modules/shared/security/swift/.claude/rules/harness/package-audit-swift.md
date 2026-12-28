---
paths:
  - "**/Package.swift"
  - "**/Package.resolved"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Package audit (Swift)

Before a push and in CI, `.githooks/pre-push.d/audit-packages-swift` fails when a package in `Package.resolved` has a known vulnerability (`osv-scanner`). A package pinned to a branch or a commit has no version there, so it is not checked. When it fails:

- Update the package to the version that fixes it. When another package holds the old one, update that one.
- With no fixed version yet: tell the user which package, what the vulnerability lets an attacker do, and whether the app uses that part. Ignore it only when the user agrees, with an `[[IgnoredVulns]]` entry (`id`, `reason`) in `osv-scanner.toml` at the root.

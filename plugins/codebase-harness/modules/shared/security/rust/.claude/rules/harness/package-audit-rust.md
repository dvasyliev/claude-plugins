---
paths:
  - "**/Cargo.toml"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Package audit (Rust)

Before a push and in CI, `.githooks/pre-push.d/audit-packages-rust` fails when a package in `Cargo.lock` has a known vulnerability (`cargo audit`). When it fails:

- Update the package to the version that fixes it (`cargo update -p <name>`). When another package pins the old one, update that one (`cargo tree -i <name>` shows which).
- With no fixed version yet: tell the user which package, what the vulnerability lets an attacker do, and whether the app uses that part. Ignore it only when the user agrees, with the advisory's id in `ignore` under `[advisories]` in `.cargo/audit.toml` and the reason in a comment.

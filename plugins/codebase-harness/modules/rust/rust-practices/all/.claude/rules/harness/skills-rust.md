---
paths:
  - "**/*.rs"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Skills (Rust)

Invoke each skill before writing the code it covers:

- `rust-best-practices`: any new or changed Rust code.
- `rust-async-patterns`: async code (tasks, channels, streams, cancellation, shared state across `.await`).

Where a skill and the project disagree, the project wins:

- **Lints:** run Clippy as the project's CI or contributing guide does, else `cargo clippy --all-targets -- -D warnings`. Do not add `--all-features`, lint settings or `#![deny(...)]` the project does not have.
- **Errors, `unwrap` and `expect`, test names, comments:** follow the code around the change.
- **Crates:** do not add one a skill names (`thiserror`, `insta`, `tokio-util`) when the project does the job another way; ask the user first.

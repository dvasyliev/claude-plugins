---
paths:
  - "**/*.rs"
  - "**/Cargo.toml"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Structure in Rust

How `structure.md` applies to a Rust project. Paths below start at the crate's `src/`.

## Units and shared code

- **Units:** domains or commands, one module each: `<unit>.rs`, with its parts in `<unit>/`.
- **Module files:** `<unit>.rs` next to `<unit>/`, not `<unit>/mod.rs`, unless the project already uses `mod.rs`. Never mix the two.
- **Units import each other:** yes, only through the unit's module file.
- **Public entry:** `<unit>.rs`. It declares its parts with a private `mod` and re-exports with `pub use` or `pub(crate) use` what others may call.
- **Visibility:** the narrowest that compiles: private, then `pub(crate)`. `pub` only for what another crate uses.
- **Shared place:** one module, chosen once per project and kept (`shared/`), with topic modules inside it.
- **Generic topic:** modules named by what they do (`shared/retry.rs`), never `utils.rs` or `helpers.rs`.
- **Composition root:** `main.rs` reads the settings, builds the clients and calls the units. More programs go in `bin/<name>.rs`, each as thin.

## Imports and tests

- **Imports:** `crate::` to reach another unit or shared code, `super::` only inside a unit. No glob imports, except `use super::*` in a test module and a crate's own prelude.
- **Cycles:** the compiler allows them between modules of one crate, so check for them yourself.
- **Test helpers:** code shared by the files of `tests/` goes in `tests/common/mod.rs`; `tests/common.rs` would run as a test of its own.

## Workspace

- Only when Growing in `structure.md` says so. Its packages are crates in one flat folder, `crates/<name>/`, with `members = ["crates/*"]`.
- A dependency that two crates use has its version in `[workspace.dependencies]`.

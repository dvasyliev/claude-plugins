<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Stack: Rust

- **Install:** nothing; Cargo fetches packages when it builds
- **One test:** `cargo test <name>`
- **Lint rules:** `[lints.clippy]` in `Cargo.toml` (in a workspace, `[workspace.lints.clippy]` with `[lints] workspace = true` in each crate); lint settings in `clippy.toml`
- **Version:** `version` in `Cargo.toml` (or in `[workspace.package]`)
- **License:** `license` or `license-file` in `Cargo.toml` (or in `[workspace.package]`)

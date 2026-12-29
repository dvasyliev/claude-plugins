---
paths:
  - "package.json"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Package audit

Before a push and in CI, `.githooks/pre-push.d/audit-packages-js` fails when a package the app ships has a known high or critical vulnerability, or a dev tool a critical one (`npm audit` or `pnpm audit`). When it fails:

- Update the package to the version that fixes it. When only a package under it pins the old one, force the fixed version (`overrides` in `package.json`; with pnpm, `overrides` in `pnpm-workspace.yaml`) and say why in the commit.
- An override does not move a package installed only as a peer of another (a bundler under its test runner): the lockfile keeps the old version. Add it as a direct dependency of the same kind (dev or not) at the fixed version instead.
- With no fixed version yet: tell the user which package, what the vulnerability lets an attacker do, and whether the app uses that part. Never lower the audit level to pass.

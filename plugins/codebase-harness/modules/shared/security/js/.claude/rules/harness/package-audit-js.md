---
paths:
  - "package.json"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Package audit

Before a push and in CI, `.githooks/pre-push.d/audit-packages-js` fails when a package the app ships has a known high or critical vulnerability (`npm audit` or `pnpm audit`). When it fails:

- Update the package to the version that fixes it. When only a package under it pins the old one, force the fixed version (`overrides` in package.json, `pnpm.overrides` with pnpm) and say why in the commit.
- With no fixed version yet: tell the user which package, what the vulnerability lets an attacker do, and whether the app uses that part. Never lower the audit level to pass.

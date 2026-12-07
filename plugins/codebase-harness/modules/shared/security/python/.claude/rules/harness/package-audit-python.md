---
paths:
  - "pyproject.toml"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Package audit

Before a push and in CI, `.githooks/pre-push.d/audit-packages-python` fails when a package in `uv.lock` the app ships has a known vulnerability (`uv audit`). When it fails:

- Update the package to the version that fixes it (`uv lock --upgrade-package <name>`). When only a package under it pins the old one, force the fixed version with `constraint-dependencies` under `[tool.uv]` and say why in the commit.
- With no fixed version yet: tell the user which package, what the vulnerability lets an attacker do, and whether the app uses that part. Ignore it only when the user agrees, with `--ignore-until-fixed <id>` in the step.

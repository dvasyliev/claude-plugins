---
paths:
  - ".github/**"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# GitHub workflows

Before a push and in CI, `.githooks/pre-push.d/audit-workflows` checks the workflows and the Dependabot config with zizmor (security holes) and actionlint (mistakes). When it fails, fix the workflow as zizmor's help link says. Suppress a finding only when it is a false alarm, with `# zizmor: ignore[<audit>]` on that line and the reason in a comment above it.

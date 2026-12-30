---
paths:
  - "tests/**/*.py"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Python tests

- Tests sit in `tests/` and run with pytest (`uv run pytest`).
- While working, run a folder or file as `uv run pytest --testmon <path>`: only the tests your changes affect. testmon sees Python changes only, so after changing another file a test reads, run that test without it. The full suite runs before a push.
- Tests never call a live or paid API: mock HTTP with `responses` (or the HTTP mocks library `.claude/rules/harness/libraries.md` names), and fake any other external service.
- A test needs no network, no credentials and no files outside the repo and a temporary folder.

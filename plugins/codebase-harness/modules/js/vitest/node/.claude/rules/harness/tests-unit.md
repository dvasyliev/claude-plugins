---
paths:
  - "**/*.{test,spec}.{js,mjs,ts}"
  - "vitest.config.*"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Unit tests

- Unit tests sit next to the code as `*.test.ts` or `*.spec.ts` (`.js`, `.mjs` too), and run with Vitest in Node (`npm test`; `npx vitest run <file>` for one; in `desktop/`: `npm run -w desktop test`).
- Tests never call a live or paid service: mock HTTP with the library `.claude/rules/harness/libraries.md` names (`msw` without that rule; when it names none, a stub of `fetch`), and fake any other external service.
- A test needs no network, no credentials and no files outside the repo and a temporary folder.

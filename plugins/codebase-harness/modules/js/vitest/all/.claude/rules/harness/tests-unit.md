---
paths:
  - "app/**/*.{test,spec}.ts"
  - "app/**/*.{test,spec}.tsx"
  - "components/**/*.{test,spec}.ts"
  - "components/**/*.{test,spec}.tsx"
  - "lib/**/*.{test,spec}.ts"
  - "lib/**/*.{test,spec}.tsx"
  - "src/**/*.{test,spec}.ts"
  - "src/**/*.{test,spec}.tsx"
  - "vitest.config.*"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Unit tests

- Unit tests sit next to the code as `*.spec.ts(x)` (Vitest, Testing Library). The config runs no other name: a `*.test.ts(x)` file never runs and nothing says so, so rename it.
- A spec that renders, a component's or a hook's (`render`, `renderHook`), is `*.spec.tsx` and runs in jsdom; a `*.spec.ts` runs in plain Node, which starts several times faster. Test logic in a `.spec.ts` of its own rather than through a rendered component.

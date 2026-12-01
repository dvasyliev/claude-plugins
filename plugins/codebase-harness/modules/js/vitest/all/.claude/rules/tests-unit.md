---
paths:
  - "app/**/*.spec.ts"
  - "app/**/*.spec.tsx"
  - "components/**/*.spec.ts"
  - "components/**/*.spec.tsx"
  - "lib/**/*.spec.ts"
  - "lib/**/*.spec.tsx"
  - "src/**/*.spec.ts"
  - "src/**/*.spec.tsx"
  - "vitest.config.*"
---

# Unit tests

- Unit tests sit next to the code as `*.spec.ts(x)` (Vitest, Testing Library).
- A spec that renders, a component's or a hook's (`render`, `renderHook`), is `*.spec.tsx` and runs in jsdom; a `*.spec.ts` runs in plain Node, which starts several times faster. Test logic in a `.spec.ts` of its own rather than through a rendered component.

---
paths:
  - "tests/**"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# End-to-end tests in Next.js

- The tests run on a production build of their own (`next build && next start` on the port after the dev server's), built again for every run that changes what the build reads (`tests/build-site.sh` reuses the last build when only test files changed); never on the dev server. The build shows bugs the dev server hides: a page Next.js drew from what it kept and then from fresh data, say.
- When the tests set a value the build inlines (a `NEXT_PUBLIC_*` variable such as a pinned "today"), they build into a folder of their own, so `next start` never serves it: `distDir: process.env.NEXT_DIST_DIR ?? ".next"` in `next.config`, `NEXT_DIST_DIR` (such as `.next-e2e`) set in `playwright.config.ts` before the web server starts, and that folder in `.gitignore` and in the ignore lists of the formatter and linter.
- Next.js keeps the pages visited before hidden in the DOM. A test id does not skip hidden elements, so scope `getByTestId` inside `getByRole("main")` or another visible region; `getByRole` alone skips them.
- A save through a server action is a POST carrying the `next-action` header. Wait for that one (`page.waitForResponse((r) => !!r.request().headers()["next-action"])`), never for any POST: another request can answer first and the test leaves before the save is done.

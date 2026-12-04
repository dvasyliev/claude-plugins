---
paths:
  - "tests/**"
  - "playwright.config.ts"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# End-to-end tests

- End-to-end tests live in `tests/<feature>/<scenario>.spec.ts`, one per file, written with the `playwright-cli` skill starting from `tests/seed.spec.ts`. Assertions come from the plan's `- expect:` lines. A `name` given as a string matches any name that contains it, so find a button or link by its whole name (`exact: true`, or a regex with `^…$`): a later element whose name includes it would make the locator match two.
- Specs import `test` and `expect` from `tests/fixtures.ts`, not `@playwright/test`: after every `goto`, `reload` and `goBack` it waits until React has taken over every link, button and field, so no click lands before React handles it. After a `goto` to a kind of page not checked yet (ids in the path count as one kind) it also checks the page with axe (WCAG 2.1 A and AA). A menu or dialog a test opens is not covered: once it is open, call `expectAccessible(page)` from `tests/fixtures.ts`. It also answers images and embeds from other sites with empty ones, and prints the browser's errors to the run's log as `[browser] ...`.
- `playwright.config.ts` says which server the tests run on, and on which port (from `PORT`, else the `port` in `.claude/harness.json`).
- Test through the browser only what a user does there. Set up the state a test starts from with a request (the `request` fixture or `page.request` to the app's API), and check a redirect or a header with `request.get(url, { maxRedirects: 0 })`, not by opening the page.
- Never wait for a fixed time (`waitForTimeout`): wait for what the user would see, a response (`page.waitForResponse`) or `waitForLoadState("networkidle")`. To load a list's next batch, scroll its last item into view (`scrollIntoViewIfNeeded`), not by a fixed distance: a fast server loads batch after batch while a long scroll goes on.
- One test per scenario: steps that share a start (the same page, the same state) go into one test, not into several that each open it again.
- A click that saves shows its result at once, before the save has finished. Wait for its response (`page.waitForResponse`) before `goto` or `reload`, or the save can be dropped.
- A passing run can still log errors. Save the whole output of every run to a file (`npx playwright test ... > <scratchpad>/e2e.log 2>&1`), never only its last lines or a `grep` for passed and failed, and search it for `Error`, `Invariant`, `Hydration`, `uncaughtException` and `[browser]`. For each error, find whether the change caused it: by the route, file or spec it names, or by running the same specs on the commit before. Fix the ones it caused; name the rest in the final report as not caused by it.
- On macOS run the end-to-end tests under `caffeinate -dims`: a Mac that sleeps fails random tests. When a run takes far longer than usual and pages time out, check `pmset -g log` for sleep before looking for a bug.
- The `pre-push` git hook runs `npm run verify` (under `caffeinate` on macOS); the push is cancelled if it fails. It skips the run when the code pushed is exactly the code a full `npm run verify` last passed on (`.githooks/verify.sh` keeps it in `.git/e2e-green`), so run the whole suite once before the last commit, not again for the push. With `releases`, a release commit whose parent is that code counts as it too, so the push after a release does not run the suite again. With `e2eOn: "ci"` in `.claude/harness.json`, the hook runs only the test files changed since the remote's commit (`--only-changed`) and CI runs the whole suite after the push; then run the feature's own specs before the last commit, not the whole suite. The project's own pre-push steps go in an executable `.githooks/pre-push.local`, which the hook runs afterwards and the harness never overwrites.

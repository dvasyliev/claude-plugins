---
name: feature
description: Use when building any user-facing feature, from the request to the last commit - spec, plan, tests first, browser check, end-to-end tests, security review and improving the harness.
---

# Building a feature

This skill applies when `feature-workflow` is in the harness modules listed in `.claude/rules/harness/harness.md`; otherwise say so and offer `/codebase-harness:setup`.

Go through the steps below in order.

A step or sentence marked with a module (such as "With `playwright`") applies only when that module is in the harness modules listed in `.claude/rules/harness/harness.md`; skip it otherwise.

## One feature per session

Every turn re-reads the whole conversation, so a feature built after another one pays for everything the first one read. When this conversation already built another feature, ask before the spec with `AskUserQuestion`: "New session" (recommended: `/clear`, then the same request) or "Continue here". On "New session", stop and wait.

## Spec

Start from the feature's spec in `docs/superpowers/specs/`, if it has one. Note what existing code is reused and what the feature replaces.

Specs and plans go where superpowers puts them, in the docs language given in `.claude/rules/harness/harness.md`: a spec (from `superpowers:brainstorming` or written by hand) in `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`, a plan in `docs/superpowers/plans/YYYY-MM-DD-<feature-name>.md` with the `writing-plans` header and a `**Spec:**` line pointing to its spec.

Then decide what the request needs:

- **Intent unclear** (vague or garbled request, several readings): ask with `AskUserQuestion` before anything else, as many questions as it takes, with a recommended option first. Never ask what the code or existing patterns already answer.
- **Intent clear, but a real design choice is open:** use `superpowers:brainstorming`.
- **Intent and design both clear:** go straight to the plan.

## Plan

Use `superpowers:writing-plans`. List each scenario's user steps with the expected outcome on `- expect:` lines.

Show the plan and wait for the user's approval when `superpowers:brainstorming` produced a written spec, or when the plan does something hard to undo: a database schema change or migration, a change to a public API, deleting data, or removing something users have. Otherwise start at once.

Before the first task, decide where to work (`main` or a worktree) as the `feature-workflow` rule says; when it calls for offering a worktree, ask in the same `AskUserQuestion` call as the plan approval, if there is one. Then carry out the plan as `.claude/rules/harness/plan-execution.md` says.

With `playwright`: make the end-to-end tests the plan's last task, so the final review that both ways of carrying it out end with covers them; that review is the feature's review. The browser check stays with you, not the subagents.

Ask the user only about what the spec leaves open, not about how to execute.

## Skills

Before the first task's code, read the skills rule of each stack the feature touches (`.claude/rules/harness/skills-*.md`) and follow it.

When the feature builds a new screen or changes how an existing one looks or works for the user (layout, cards, tables, spacing, flow), invoke the design skill that rule names for a new or changed screen before the first code, also when the plan is carried out by subagents, and pass its direction to them. Before calling it done, look at the result on a screenshot of every screen it touched. A feature that does not change the look skips this.

## Unit tests first (with `vitest` or `pytest`)

Use `superpowers:test-driven-development`: write the tests, watch them fail in the unit tests (`npm test` or `uv run pytest`), then implement.

## Browser check

Drive the feature as the project's browser or app rule says (`browser-check.md`, or the app's skills rule) and confirm the `- expect:` outcomes. Without such a rule, skip this step.

## End-to-end tests (with `playwright`)

With `playwright`: write them for the feature's happy paths only, one per main scenario.

While working, run only the feature's own spec files (`npx playwright test tests/x/y.spec.ts`). Commits after each task are fine; run the whole suite with `npm run verify` once, before the last commit (with `e2eOn: "ci"` in `.claude/harness.json`, CI runs it after the push instead). After every run, read its log for errors as `tests-e2e.md` says; a run that passes but logs an error the feature caused is not done.

## Security review (with `security`)

With `security`: once the feature's code is committed, invoke the `security-review` skill (built into Claude Code), which reviews the changes not yet pushed. Fix each finding it reports, or tell the user why one does not apply.

It reviews every commit not yet pushed. When those hold more than this feature (the project works on `main` without pushing, or other agents commit there), first write the feature's own diff to a file in the scratchpad (`git log` of the feature's commits, then `git diff -U10 <first>~1 HEAD -- <the paths they touched>`), and pass `args` to the skill naming that file and saying to review only it. Otherwise it gets every other change too.

## Improve the harness

Invoke the `codebase-harness:self-improve` skill.

## Finish

End your last message with one line: start the next feature or task in a new session (`/clear`). The spec and plan stay in `docs/superpowers/`, so nothing is lost.

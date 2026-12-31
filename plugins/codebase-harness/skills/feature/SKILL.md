---
name: feature
description: Use when building any user-facing feature, from the request to the last commit - spec, plan, tests first, browser check, end-to-end tests, screenshots, change review, security review and improving the harness.
---

# Building a feature

This skill applies when `feature-workflow` is in the harness modules listed in `.claude/rules/harness/harness.md`; otherwise say so and offer `/codebase-harness:setup`.

Go through the steps below in order.

A step or sentence marked with a module (such as "With `playwright`") applies only when that module is in the harness modules listed in `.claude/rules/harness/harness.md`; skip it otherwise.

## Someone else's project (with `local`)

With `local`: the rule `.claude/rules/harness/local.md` wins over the steps below. Before the spec, read the project's contributing guide and create the feature's branch as that rule says. The spec and plan stay uncommitted.

## One feature per session

Every turn re-reads the whole conversation, so a feature built after another one pays for everything the first one read. When this conversation already built another feature, ask before the spec with `AskUserQuestion`: "New session" (recommended: `/clear`, then the same request) or "Continue here". On "New session", stop and wait.

## Spec

Start from the feature's spec in `docs/superpowers/specs/`, if it has one. A draft, a mock-up or a list of decisions in the request is input, not the spec: check it against the code.

List the **places** the feature touches: find where the most similar existing feature appears in the code (screens, menus, shortcuts, search, settings, notifications). One line each: what the new feature does there, or "not here" and what the user sees instead. Note what the feature replaces.

Note what the feature **reuses**: for each number, rule and UI element it shows, name the existing function or component it uses, found by searching for what it does, not for a file name. A new one needs a line saying why. UI copies the pattern of a named existing screen (cards, tables, filters, empty and loading states). When the feature shows a value that another place already shows, a test checks that both are equal.

List the **side effects**: for every existing function, service or store the feature reaches in a new way (a new caller, another kind of input, another route to the same data), read its code and its other callers.

- What else it does besides its result: saves, remembers, sends, counts, notifies, caches.
- What the usual route checks or leaves out first, and whether the new route still does.

One line each, with what must hold for the feature. Every one that could go wrong gets a test in the plan.

For anything the feature keeps or shows after an action, write what happens to it when its data changes, a step fails or comes late, the work is interrupted, or the action runs twice, and what clears each wait or error. A big feature does this in steps 6 and 7 of the deep spec.

Specs and plans go where superpowers puts them, in the docs language given in `.claude/rules/harness/harness.md`: a spec (from `superpowers:brainstorming` or written by hand) in `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`, a plan in `docs/superpowers/plans/YYYY-MM-DD-<feature-name>.md` with the `writing-plans` header and a `**Spec:**` line pointing to its spec.

Then decide what the request needs:

- **Big:** three or more places, and it changes how existing things work or stores something new. Say so in one line, with "quick" to skip, and follow [references/deep-spec.md](references/deep-spec.md) instead of the points below. The user can also ask for it with "deep".
- **Intent unclear** (vague or garbled request, several readings): ask with `AskUserQuestion` before anything else, as many questions as it takes, with a recommended option first. Never ask what the code or existing patterns already answer.
- **Intent clear, but a real design choice is open:** use `superpowers:brainstorming`.
- **Intent and design both clear:** go straight to the plan, with the places in it.

## Plan

Use `superpowers:writing-plans`. List each scenario's user steps with the expected outcome on `- expect:` lines. Every place where the feature works gets one.

Show the plan and wait for the user's approval when `superpowers:brainstorming` produced a written spec, or when the plan does something hard to undo: a database schema change or migration, a change to a public API, deleting data, or removing something users have. Otherwise, and after an approved deep spec, start at once.

Before the first task, decide where to work (`main` or a worktree) as the `feature-workflow` rule says; when it calls for offering a worktree, ask in the same `AskUserQuestion` call as the plan approval, if there is one. Then carry out the plan as `.claude/rules/harness/plan-execution.md` says, following "Skills" and "Unit tests first" below from its first task; when its tasks are done, go on from "Browser check".

With `playwright`: make the end-to-end tests the plan's last task, so the final review that both ways of carrying it out end with covers them; that review is the feature's review. The browser check stays with you, not the subagents.

Ask the user only about what the spec leaves open, not about how to execute.

## Skills

Before the first task's code, read the skills rule of each stack the feature touches (`.claude/rules/harness/skills-*.md`) and follow it.

When the feature builds a new screen or changes how an existing one looks or works for the user (layout, cards, tables, spacing, flow), invoke the design skill that rule names for a new or changed screen before the first code, also when the plan is carried out by subagents, and pass its direction to them. Before calling it done, look at the result on a screenshot of every screen it touched (with `ui-check`: the "UI check" step). A feature that does not change the look skips this.

## Unit tests first (with a unit test module)

Use `superpowers:test-driven-development`: write the tests, watch them fail (run one with the **One test** line of the `stack-*.md` rule), then implement.

When `skipChecks` in `.claude/harness.json` leaves a test check out of the end of a turn, run its full command from `harness.md` once before the last commit.

## Browser check

Drive the feature as the project's browser or app rule says (`browser-check.md`, or the app's skills rule) and confirm the `- expect:` outcomes. Without such a rule, skip this step.

## End-to-end tests (with `playwright`)

With `playwright`: write them for the feature's happy paths only, one per main scenario.

Run them as `tests-e2e.md` says: the feature's own specs while working, then the whole suite once before the last commit (with `e2eOn: "ci"` or `"ci-weekly"` in `.claude/harness.json`, only the feature's own specs: CI runs the whole suite). After every run, read its log for errors; a run that passes but logs an error the feature caused is not done.

## UI check (with `ui-check`)

With `ui-check`, and when the feature changes anything the user sees: this step is required, also when every test is green and when the browser check already passed. Commit the UI code, then follow `.claude/rules/harness/ui-check.md`: a screenshot of every state on an `- expect:` line, light and dark, and an existing counterpart to compare with; open each one. It stays with you, not the subagents. It is the same through a pull request, a worktree or straight on `main`: do it before the last commit and before any merge or push; when a later step changes the UI again, take the affected screenshots again.

Show 2–4 of them, made small, in the final report, and write in the pull request's description what you looked at.

## Change review

Once the feature's code is committed, and before the security review, a push or a pull request, read the feature's whole diff yourself, also when subagents or a final review already looked at it:

- **Every file has a reason:** start from the list of changed files (`git diff --stat` against the commit the feature started from). Undo what the feature does not need: existing code moved, renamed or rewritten along the way, a changed signature nothing uses.
- **Nothing extra:** no code nobody calls, no value or option with only one possible case, no copy of something the project already has.
- **Edge cases:** walk each new list, selection, bulk action and load through: nothing left, exactly one left, a page that adds nothing new while more remain, a failed or late answer, and the state after each.

- **Side effects:** check the spec's list against the final code, and add what the code reaches now and the list does not name.

For a **big** feature, also give a fresh subagent the diff and the code, without your list or conclusions, and one question: which existing rules, checks and protections of the project does this change get round, and what else now happens on its new routes that nobody asked for? For each answer it names the input, the code path and the wrong result. Ask it too: what in this diff does the project already do elsewhere? For each such answer, reuse it, or say why it differs.

A suspected bug is only a guess until a test fails because of it: write that test first, then fix it. When the test passes, leave the code alone. Look for a confirmed bug in every other place or app that does the same thing.

## Security review (with `security` or `local`)

With `security` or `local`: once the feature's code is committed, invoke the `security-review` skill (built into Claude Code), which reviews the changes not yet pushed. Fix each finding it reports, or tell the user why one does not apply.

It reviews every commit not yet pushed. When those hold more than this feature (the project works on `main` without pushing, or other agents commit there), first write the feature's own diff to a file in the scratchpad (`git log` of the feature's commits, then `git diff -U10 <first>~1 HEAD -- <the paths they touched>`), and pass `args` to the skill naming that file and saying to review only it. Otherwise it gets every other change too.

## Improve the harness

Invoke the `codebase-harness:self-improve` skill.

## Finish

End your last message with one line: start the next feature or task in a new session (`/clear`). The spec and plan stay in `docs/superpowers/`, so nothing is lost.

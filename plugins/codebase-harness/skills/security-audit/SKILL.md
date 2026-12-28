---
name: security-audit
description: Use when the user wants to check the whole project for security problems - vulnerable packages, unsafe GitHub workflows, installed skills that fail their security audits, the linters' security rules - choose what to fix, and optionally run a deep AI scan of the code with the Claude Security plugin.
---

# Security audit

One command for every security check the harness has. First it runs the checks that cost no AI tokens on the whole project, reports what they find and fixes what the user picks. Step 2, only when the user asks for it, runs a deep scan of the code with the Claude Security plugin: it finds what no check sees (a route that skips the user's rights, an injection), but takes a long time and many tokens, so it is for once in a while, not every push.

**Template:** `$HARNESS_TEMPLATE` if set, else this plugin's folder: two folders up from this skill's base directory.

## Questions

Ask as `../../references/questions.md` (from this skill's base directory) says.

## 1. Look at the project

1. If `.claude/harness.json` is missing, or its `modules` has neither `security` nor `local`, the project lacks the checks: ask whether to run `/codebase-harness:setup` (to add the `security` module) now or stop.
2. Run `git status --short`. If anything is uncommitted, stop and tell the user: the fixes are committed one by one, and the changes may be another agent's.

## 2. Run the checks

From the project root, each one to the end even when an earlier one fails:

- Each `.githooks/pre-push.d/audit-*` step, as `sh <step> </dev/null` (the workflows with zizmor and actionlint; the packages with `npm audit`, `pnpm audit`, `uv audit`, `cargo audit`, or `osv-scanner` for Swift and Android). With `local` there are no such steps: run `cargo audit` when there is a `Cargo.lock` and it is installed. A step that says it skipped (no uv, no cargo-audit, no osv-scanner, no lockfile) is named in the report, not a finding.
- `node <template>/tasks/skills-audit.mjs`: the security audits on skills.sh of the installed skills this project uses, the ones it had before the harness included: those in `.claude/skills/`, and in `user` scope the ones in `~/.claude/skills/` that `.claude/harness.json` turns on (never the user's other machine skills). It prints a line for each skill an audit fails (a finding), and for each it could not check (no audit on skills.sh, or no repo known: named in the report as "no audit", not a finding). Each line says the skill's scope (`project` or `user`) and `harness` when the harness chose it. A `harness` skill whose failure the plugin accepts (at that provider and risk level, with why) is printed as "accepted by the harness": named in the report with its reason, not a finding.
- `node <template>/tasks/hidden-text.mjs`: invisible characters (zero-width, text-direction overrides, Unicode tags) in what Claude reads as instructions: `.claude/` (skills, rules, agents, commands, settings), `CLAUDE.md`, `AGENTS.md`, `.mcp.json`, and in `user` scope the machine skills `.claude/harness.json` turns on. They can hide an instruction a person never sees. It prints `<file>:<line>: <code points>` for each line that has one (a finding), and `not checked (binary): <file>` for a binary file it did not read (name these to the user).
- The `check` script (`bash .claude/hooks/check-all.sh --force` in a project without `package.json`): its linters carry the security rules (oxlint or ESLint, ruff `S`), and on `electron` the desktop security test.

## 3. Report

Write the report in chat, in the user's language: one table per check that found something (the check, then `| # | Where | What is wrong | Fix |`, with the `|---|` row), numbered across the report. Group one problem in many places into one finding (one package in several paths, one rule in many files). A vulnerable package gives its name, the severity and the fixed version, or "no fix yet". Leave out findings of the `check` script that are not about security (types, formatting, unused code); end with one line saying it also failed on those, when it did.

With no findings, say so; go to step 5, or to step 4 for the skills with no audit when there are any.

## 4. Fix

Skills are never changed here but in one case:

- A `harness` skill an audit fails: no fix offered. The report says the plugin's author changes the harness's skills, and the user can tell them.
- A `user` skill (in `~/.claude/skills/`, which other projects use too): report only, never deleted.
- A `project` skill that is not the harness's and that an audit fails: offered for deletion from the project (its folder and its `skills-lock.json` entry).
- A file with invisible characters: show the line with each character as its code point (`<U+200B>`) and say whether it hides text. The fix offered is deleting the characters; in a `user` skill or a `harness` one, report only, as above.
- A skill with no audit: offer, as one multiple-choice question with one option per skill, to read it. For each one picked, read its folder (in `~/.claude/skills/` for a `user` one) and say whether it runs scripts, downloads anything, sends data anywhere or tells Claude to run commands, and what. Nothing is changed.

Ask which findings to fix: one question per check, one option per finding (its number and a short label; the fix as description). Then fix each chosen one as the rule of its check says (`package-audit-js.md`, `package-audit-python.md`, `package-audit-rust.md`, `github-workflows.md`, the stack's `security-*.md`), run that check again to confirm the finding is gone, and commit. With `local`, only report: a fix to someone else's project is a change of its own, made when the user asks for it. A finding the user did not pick stays in the report as it is.

## 5. Offer the deep scan

Ask with one question, header in the user's language for "Deep scan", `multiSelect: false`:

- "No" (recommended): its description says the checks above run before every push anyway.
- "Scan the changes": the commits not yet pushed. Description: a few minutes and fewer tokens than the whole code.
- "Scan the whole code": description: can take an hour or more and many tokens (a large share of a usage limit); best run once, before a release or a launch, on the most capable model.

The harness does not turn the Claude Security plugin on, because its skills and agents take up context in every session; it is on only for a scan. If the `claude-security:claude-security` skill is missing, run `claude plugin enable claude-security@claude-plugins-official --scope local` (`claude plugin install` with the same arguments when `claude plugin list` does not show it), then ask the user to run `/reload-plugins` and to say when it is done.

On a scan: invoke the `claude-security:claude-security` skill with the job in words ("scan the codebase", or "scan my branch's changes"). It asks for its own confirmation of time and cost, and writes its report to `CLAUDE-SECURITY-<timestamp>/`; it also offers to turn the findings into patch files. When the scan and its patches are done and you turned the plugin on for it, turn it off: `claude plugin disable claude-security@claude-plugins-official --scope local`.

At the end, tell the user in short: what was fixed, the commits, the findings left, and whether the deep scan ran.

---
name: review
description: Use when the user asks why Claude Code sessions cost so much, are slow or compact often, wants their sessions, token use, context, cache, subagents, skills or MCP servers reviewed for a period or project, or wants a finished run of a skill, subagent or script reviewed for what to improve, or wants agent quality measured (rework, first-pass review verdicts) or a skill change compared before/after (аналіз сесій, якість агентів, переробки, порівняти до і після, токени, витрати, швидкість, контекст, кеш, компакт, субагенти, як оптимізувати скіл, що покращити, ретро).
---

# Review Claude Code sessions

Finds where sessions lose money, time and context, and proposes concrete fixes, ranked. A script measures; you judge. Change nothing until the user picks.

Claude Code's own `/usage` (which skills, subagents, plugins and MCP servers used the plan's limit, over 24 h or 7 days), `/insights` (an HTML report of the last month) and `/context` (the current context) show how much. This skill adds why, per session, and what to change. When the user only asks how much of the limit is left or went where, point them to `/usage` instead.

## Choose the mode

- **A run that just finished in this conversation** (a skill, subagent or pipeline on real data): measure only this session with `--session ${CLAUDE_SESSION_ID}`, then add what you saw yourself (catalogue group G, author corrections). Short report: Findings and Fixes only.
- **Agents: quality and before/after:** the user asks how well their subagents work, what rework costs, or whether a change to a skill or agent helped. Run the agents mode (section 4) instead of 1–3.
- **Sessions over a period:** default the current project (with its worktrees and subfolders), last 7 days. The user may name another period (`--days 14`, `--since 2026-11-20 --until 2026-11-30`), another project (`--project <path>`), all projects (`--all`) or sessions (`--session <id prefix>`). Full report from the template.

## 1. Measure

```bash
node "${CLAUDE_SKILL_DIR}/scripts/measure.mjs" [--project <path> | --all] [--days 7 | --since <date> --until <date>] [--session <prefix>]
```

One pass over the transcripts in `~/.claude/projects/`; a week of one busy project takes under 10 s. It prints the cost, Claude Code's own total for the same sessions (`Check`), shares, sessions, subagent types, tool results, costliest responses, start context per entrypoint (VS Code, terminal, Desktop) and the signals (`A1`…`F5`) with counts and the worst examples.

To look closer at a flagged session, only these:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/measure.mjs" --prompts <id>   # the author's messages and the session's subagents
node "${CLAUDE_SKILL_DIR}/scripts/measure.mjs" --scripts <id>   # the first lines of each inline script
node "${CLAUDE_SKILL_DIR}/scripts/measure.mjs" --hook <text>    # F6: 5 fires of one hook with the step after each
```

Keep the review itself cheap:

- Never read raw `.jsonl` transcripts with Read, cat or grep: one session is megabytes. Use the script's modes; if something is missing, add a mode to the script rather than reading transcripts by hand.
- Use `--prompts` and `--scripts` only on the 3–5 sessions the signals point to. `--prompts` prints each author message cut to 300 chars, so a long session gives a few thousand tokens.
- When the user wants a quick look, skip the **Read** items and name them under Limits instead.
- When the period needs reading many sessions (author corrections over a month), give it to one subagent on Sonnet with the session ids and the questions; it returns text, not dumps.

## 2. Judge

Read [references/catalogue.md](references/catalogue.md). For each signal, find its entry: why it costs, the fix, and when it is not a problem. Then:

1. Check the project's instructions (CLAUDE.md, `.claude/rules/`, agent frontmatter) before calling something a problem: an agent kept on Opus or a step done in the main session may be a deliberate rule. Name such cases under "Not a problem" in one line.
2. Find the cause, not the symptom: 40 compactions are a symptom; a big start context, several tasks in one session or wide reading on Opus are causes.
3. Look for what the script cannot see (catalogue items marked **Read**): author corrections (F4), prose rules a check could enforce (E3), mechanical work on the main model (C3), jobs to split or merge (D6), and for a run, group G.
4. Price each fix: the saving per week from the script's numbers, or the minutes saved. Drop fixes worth less than they cost to keep.
5. Keep a finding only when it names at least one session id and a number from the script (or, for a **Read** item, the quoted message or line). Drop the rest.

## 3. Report

Fill [references/report-template.md](references/report-template.md). Every fact carries its number; every fix names the file and the edit. Rank fixes by saving per effort, at most 7, and end with the 1–2 to do first.

When an earlier report of this kind sits where the project keeps reports, compare with it in the Summary: cost per day, the top signals, and whether the fixes it proposed show in the numbers.

Save the period report where the project's instructions put reports (for example `docs/superpowers/reports/…`); without such a place, give it in chat. A run review goes in chat.

Last, measure what the review itself cost and put it under Limits:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/measure.mjs" --session ${CLAUDE_SESSION_ID} --days 1 --total
```

Ask the user which fixes to apply (multi-select). Make no changes before that.

## 4. Agents mode

```bash
node "${CLAUDE_SKILL_DIR}/scripts/measure.mjs" --agents [--project <path> | --all] [--days 7 | --since <date> --until <date>] [--compare <from>..<to>] [--task-key '<regex>'] [--json]
```

Per subagent type: runs, median $ and minutes per run, total $, **rework** (runs that repeat the same task in a session: their $ and share), **first pass** (share of tasks whose first review verdict was PASS, from `VERDICT: PASS|FAIL` or `<item>: PASS|FAIL` lines in the run's report), rounds (verdicts per task) and tool errors; then the top rework tasks. `--compare` prints `before → now (±%)`; `(few)` marks fewer than 5 runs or tasks, too few to judge.

- **Before/after:** ask for the date of the change, then compare equal spans on both sides of it.
- **Task keys:** the header says how tasks were matched. Mostly `description` with round words in them ("Review X", "Re-review after fix") undercounts rework; look at a few descriptions in `--prompts` and pass `--task-key` with a regex whose first group is the task (an id, a ticket, a file name) from the description or the prompt.
- **Judge:** high rework or low first pass means the writer misses what the reviewer checks: read 2–3 FAIL reports of the top rework tasks (`--prompts <session>`) and find the rule the writer lacks (catalogue D8, D9). A re-run the user asked for (a new requirement) is not a failure: say so when the top rework tasks show it.
- **Report:** the Agents section of [references/report-template.md](references/report-template.md), with fixes as in section 3, in chat unless the user asks for a file.

## Do not propose

- Loosening rules on deleting, publishing or permissions.
- Edits to vendored or third-party skills and plugins (suggest them upstream).
- Generic advice ("write shorter prompts") without a concrete edit and a number.

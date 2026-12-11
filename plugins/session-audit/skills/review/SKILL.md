---
name: review
description: Use when the user asks why Claude Code sessions cost so much, are slow or compact often, what mistakes the agent keeps making, what they had to correct or repeat, wants their sessions, token use, context, cache, subagents, skills or MCP servers reviewed for a period or project, or wants a finished run of a skill, subagent or script reviewed for what to improve, or wants agent quality measured (rework, first-pass review verdicts) or a skill change compared before/after. Takes a group as its argument - cost, issues, rework or all (аналіз сесій, помилки агента, виправлення, що я повторював, якість агентів, переробки, порівняти до і після, токени, витрати, швидкість, контекст, кеш, компакт, субагенти, як оптимізувати скіл, що покращити, ретро).
---

# Review Claude Code sessions

Finds where sessions lose money, time and context, what the agent keeps getting wrong, and proposes concrete fixes, ranked in three levels. A script measures; you judge. Change nothing until the user picks.

Claude Code's own `/usage` (which skills, subagents, plugins and MCP servers used the plan's limit, over 24 h or 7 days), `/insights` (an HTML report of the last month) and `/context` (the current context) show how much. This skill adds why, per session, and what to change. When the user only asks how much of the limit is left or went where, point them to `/usage` instead.

## Choose the group

The skill argument names the group: `/session-audit:review cost`, `issues`, `rework` or `all`. No argument means `all`. A period comes in words as before (see "Choose the mode").

| Group | What it answers | Steps |
|:--|:--|:--|
| `cost` | Where money, time, context and cache go (catalogue A–F, without F4) | 1–3 |
| `issues` | Every mistake the agent made that the author had to catch, across all sessions of the period, not a sample (catalogue I) | 4 |
| `rework` | Rework and first-pass review verdicts of subagents, before/after a change (catalogue D8, D9) | 5 |
| `all` | All three; one section each in one report, Summary first | 1–5 |

### Levels (every group)

Findings and fixes are split into **Critical**, **Important** and **Minor**. Nothing is dropped for being small: small items go to Minor. There is no limit on how many items a level holds.

- `cost`: by saving per week. **Critical**: a saving of 20% or more of the period's cost, or one of the top 3 by saving. **Important**: 5% up to 20%. **Minor**: under 5%.
- `issues`: see step 4.
- `rework`: by rework $ and first-pass share per subagent type, the worst first. **Critical**: rework share 30%+ of the type's cost or first pass under 60% (5+ tasks). **Important**: rework share 15–30% or first pass 60–80%. **Minor**: the rest.

The Summary names the 1–2 fixes to do first.

## Choose the mode

- **A run that just finished in this conversation** (a skill, subagent or pipeline on real data): measure only this session with `--session ${CLAUDE_SESSION_ID}`, then add what you saw yourself (catalogue group G, author corrections). Short report: Findings and Fixes only. No group is needed.
- **Sessions over a period:** default the current project (with its worktrees and subfolders), last 7 days. The user may name another period (`--days 14`, `--since 2026-11-20 --until 2026-11-30`), another project (`--project <path>`), all projects (`--all`) or sessions (`--session <id prefix>`). Full report from the template, for the chosen group.

## 1. Measure (`cost`)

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

## 2. Judge (`cost`)

Read [references/catalogue.md](references/catalogue.md). For each signal, find its entry: why it costs, the fix, and when it is not a problem. Then:

1. Check the project's instructions (CLAUDE.md, `.claude/rules/`, agent frontmatter) before calling something a problem: an agent kept on Opus or a step done in the main session may be a deliberate rule. Name such cases under "Not a problem" in one line.
2. Find the cause, not the symptom: 40 compactions are a symptom; a big start context, several tasks in one session or wide reading on Opus are causes.
3. Look for what the script cannot see (catalogue items marked **Read**): prose rules a check could enforce (E3), mechanical work on the main model (C3), jobs to split or merge (D6), and for a run, group G. Author corrections are the `issues` group, not this one.
4. Price each fix: the saving per week from the script's numbers, or the minutes saved, and put it in its level. A fix worth less than it costs to keep goes to Minor, with that said.
5. Keep a finding only when it names at least one session id and a number from the script (or, for a **Read** item, the quoted message or line). Drop the rest.

## 3. Report (`cost`)

Fill [references/report-template.md](references/report-template.md). Every fact carries its number; every fix names the file and the edit. Sort the fixes into Critical, Important and Minor by the thresholds above, and end the Summary with the 1–2 to do first.

When an earlier report of this kind sits where the project keeps reports, compare with it in the Summary: cost per day, the top signals, and whether the fixes it proposed show in the numbers.

Save the period report where the project's instructions put reports (for example `docs/superpowers/reports/…`); without such a place, give it in chat. A run review goes in chat.

Last, measure what the review itself cost and put it under Limits:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/measure.mjs" --session ${CLAUDE_SESSION_ID} --days 1 --total
```

Ask the user which fixes to apply (multi-select). Make no changes before that.

## 4. Issues group (`issues`)

Every mistake the agent made that the author had to catch, across all sessions of the period. Not a sample: read all of them.

1. Run `--issues` for the period (same period and project options as step 1):

   ```bash
   node "${CLAUDE_SKILL_DIR}/scripts/measure.mjs" --issues [--out <file>] [--project <path> | --all] [--days 7 | --since <date> --until <date>]
   ```

   The script writes the full output to a file (`--out`, else a new folder in the OS temp dir) and prints only three kinds of lines: `Total:` (sessions, author messages, rejections, repeated errors, ~tokens), `File:` (the path) and one `batch N: <first id8>..<last id8>, lines <from>-<to> (~Xk tokens)` per batch of about 30k tokens, made of whole sessions. In the file, per session (`<id8> <project>: <first prompt>`): every author message with its time (cut to 500 chars), every tool call the user rejected (tool, input head, and the user's reason when they gave one) and tool errors whose first line repeats 2+ times in the session. Sessions with no author message beyond the first are skipped.

2. **Never Read the file in the main session.** Start one subagent on Sonnet per batch, all in parallel. Each is told to Read only its line range of the file (`offset` and `limit`) and the project's instruction files to check rules against (CLAUDE.md, `.claude/rules/`, the skills and agent files the sessions used), and this task: return a list of mistakes, each with session id, the quoted author message (or the rejection or the error), what the agent did wrong, and the rule it broke if one exists. Text only, no dumps. The main session only merges their lists.

3. Merge the same mistake across sessions into one item with its count and session ids. Set the level:
   - **Critical**: the author said the same thing 2+ times (in one or several sessions), even if they never said "fix it"; or the agent broke a rule already written in the project's instructions (CLAUDE.md, `.claude/rules/`, skills, agent files); or the mistake broke, deleted or published something, or wasted a paid step.
   - **Important**: corrected once; or the agent repeated the same mistake itself 2+ times (the same failing command, the same rejected approach).
   - **Minor**: answer format, language, style, wording.

4. Every item names at least one session id and the quoted message. Every Critical item gets a fix, proposed as mandatory: a sentence in the skill, agent or rule at the step where it applies, or a check or hook when a tool can enforce it (catalogue E3). Important and Minor items get a fix when one is clear.

Report it with the `issues` section of [references/report-template.md](references/report-template.md), in chat unless the user asks for a file.

## 5. Rework group (`rework`)

```bash
node "${CLAUDE_SKILL_DIR}/scripts/measure.mjs" --agents [--project <path> | --all] [--days 7 | --since <date> --until <date>] [--compare <from>..<to>] [--task-key '<regex>'] [--json]
```

`--rework` works the same as `--agents`. Per subagent type: runs, median $ and minutes per run, total $, **rework** (runs that repeat the same task in a session: their $ and share), **first pass** (share of tasks whose first review verdict was PASS, from `VERDICT: PASS|FAIL` or `<item>: PASS|FAIL` lines in the run's report), rounds (verdicts per task) and tool errors; then the top rework tasks. `--compare` prints `before → now (±%)`; `(few)` marks fewer than 5 runs or tasks, too few to judge.

- **Before/after:** ask for the date of the change, then compare equal spans on both sides of it.
- **Task keys:** the header says how tasks were matched. Mostly `description` with round words in them ("Review X", "Re-review after fix") undercounts rework; look at a few descriptions in `--prompts` and pass `--task-key` with a regex whose first group is the task (an id, a ticket, a file name) from the description or the prompt.
- **Judge:** high rework or low first pass means the writer misses what the reviewer checks: read 2–3 FAIL reports of the top rework tasks (`--prompts <session>`) and find the rule the writer lacks (catalogue D8, D9). A re-run the user asked for (a new requirement) is not a failure: say so when the top rework tasks show it.
- **Report:** the `rework` section of [references/report-template.md](references/report-template.md), types sorted worst first, findings and fixes in the three levels, in chat unless the user asks for a file.

## Do not propose

- Loosening rules on deleting, publishing or permissions.
- Edits to vendored or third-party skills and plugins (suggest them upstream).
- Generic advice ("write shorter prompts") without a concrete edit and a number.

---
name: rework
description: Use when the user asks how well their subagents work, what rework costs, how often work passes review the first time, or whether a change to a skill or agent helped before/after (переробки, якість субагентів, перший прохід рев'ю, порівняти до і після).
---

# Rework: quality of subagents

First read [common rules](${CLAUDE_PLUGIN_ROOT}/references/common.md): period options, levels, report, cost of the review itself. This skill covers the rework and first-pass review verdicts of subagents.

## 1. Measure

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --agents [--project <path> | --all] [--days 7 | --since <date> --until <date>] [--compare <from>..<to>] [--task-key '<regex>'] [--json]
```

`--rework` works the same as `--agents`. Per subagent type: runs, median $ and minutes per run, total $, **rework** (runs that repeat the same task in a session: their $ and share), **first pass** (share of tasks whose first review verdict was PASS, from `VERDICT: PASS|FAIL` or `<item>: PASS|FAIL` lines in the run's report), rounds (verdicts per task) and tool errors; then the top rework tasks. `--compare` prints `before → now (±%)`; `(few)` marks fewer than 5 runs or tasks, too few to judge.

- **Before/after:** ask for the date of the change, then compare equal spans on both sides of it.
- **Task keys:** the header says how tasks were matched. Mostly `description` with round words in them ("Review X", "Re-review after fix") undercounts rework; look at a few descriptions with `--prompts <session>` and pass `--task-key` with a regex whose first group is the task (an id, a ticket, a file name) from the description or the prompt.

## 2. Judge

High rework or low first pass means the writer misses what the reviewer checks: read 2–3 FAIL reports of the top rework tasks (`--prompts <session>`) and find the rule the writer lacks (catalogue D8, D9 in [the catalogue](${CLAUDE_PLUGIN_ROOT}/references/catalogue.md)). A re-run the user asked for (a new requirement) is not a failure: say so when the top rework tasks show it.

Levels, per subagent type, worst first (by rework $ and first-pass share). **Critical**: rework share 30% or more of the type's cost, or first pass under 60% over 5+ tasks. **Important**: rework share 15% up to 30%, or first pass 60% up to 80%. **Minor**: the rest.

## 3. Report

The Rework template of [report-template.md](${CLAUDE_PLUGIN_ROOT}/references/report-template.md), in chat unless the user asks for a file, then the closing steps of the common rules.

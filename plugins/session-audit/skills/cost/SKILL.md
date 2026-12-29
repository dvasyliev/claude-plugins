---
name: cost
description: Use when the user asks why Claude Code sessions cost so much, are slow or compact often, or wants tokens, context, cache, subagents, skills or MCP servers reviewed for a period or project, or a finished run of a skill, subagent or script reviewed or a skill change compared before/after by cost (чому дорого, токени, витрати, кеш, контекст, компакт, швидкість, як оптимізувати скіл, порівняти до і після, ретро).
argument-hint: "[--sessions all|this] [--days N]"
---

# Cost: where sessions lose money, time and context

First read [common rules](${CLAUDE_PLUGIN_ROOT}/references/common.md): period or one-run scope, before/after compare, levels, report, cost of the review itself. This skill covers the money, time, context and cache of sessions. For a one run, use the scope rule there (group G).

## 1. Measure

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" [--sessions all|this] [--days 1 | --since <date> --until <date>]
```

One pass over the transcripts in `~/.claude/projects/`; a week of one busy project takes under 10 s. It prints the cost, Claude Code's own total for the same sessions (`Check`), shares, sessions, subagent types, tool results, costliest responses, start context per entrypoint (VS Code, terminal, Desktop) and the signals (`A1`…`F5`) with counts and the worst examples.

To look closer at a flagged session, only these (on the sessions the signals and the `run` rows point to; `--prompts` prints each author message cut to 300 chars):

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --prompts <id>   # the author's messages and the session's subagents
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --scripts <id>   # the first lines of each inline script
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --steps <id> --around "<text>"   # the tool calls before and after one author message, to check a finding's cause
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --hook <text>    # F6: 5 fires of one hook with the step after each
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --sources        # when asked what fills "Your prompts" or which Bash/Read calls cost most: $ per source of context (tool results by command and path, attachments, hooks, skill texts, subagent prompts), by kind, session and agent type; takes ~30 s a week
```

Before/after: run the command over each period (`--since`/`--until`) and compare the cost per day and the signal counts.

## 2. Judge

Read [the catalogue](${CLAUDE_PLUGIN_ROOT}/references/catalogue.md), groups A–E, F without F4, and G for a run. For each signal, find its entry: why it costs, the fix, and when it is not a problem. Then:

0. Read the decisions log and challenge every finding before showing it ("Decisions log" in the common rules): fixed items are not reported again and covered ones go under "already covered". Give every row of the coverage table its verdict ("Coverage" in the common rules).
1. Check the project's instructions (CLAUDE.md, `.claude/rules/`, agent frontmatter) before calling something a problem: an agent kept on Opus or a step done in the main session may be a deliberate rule. Name such cases under "Not a problem" in one line.
2. Find the cause, not the symptom: 40 compactions are a symptom; a big start context, several tasks in one session or wide reading on Opus are causes.
3. Look for what the script cannot see (items marked **Read**): prose rules a check could enforce (E3), mechanical work on the main model (C3), jobs to split or merge (D6). Author corrections belong to the `issues` skill.
4. Price each fix: the saving per week from the script's numbers, or the minutes saved.
5. Put each fix in a level by its saving per week. **Critical**: 20% or more of the period's cost. **Important**: 5% up to 20%. **Minor**: under 5%. Being among the biggest savings is not a level by itself. Add up the same loss over all its sessions before you set the level.

## 3. Report

The Cost template of [report-template.md](${CLAUDE_PLUGIN_ROOT}/references/report-template.md), then the closing steps of the common rules.

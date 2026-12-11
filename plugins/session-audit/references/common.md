# Common rules of the session-audit skills

Read this first. Every skill (`cost`, `issues`, `all`) follows it. A script measures; you judge. Change nothing until the user picks.

Claude Code's own `/usage` (which skills, subagents, plugins and MCP servers used the plan's limit, over 24 h or 7 days), `/insights` (an HTML report of the last month) and `/context` (the current context) show how much. These skills add why, per session, and what to change. When the user only asks how much of the limit is left or went where, point them to `/usage` instead.

## Period and project

Default: the current project (with its worktrees and subfolders), last 7 days. The user may name another period (`--days 14`, `--since 2026-11-20 --until 2026-11-30`), another project (`--project <path>`), all projects (`--all`) or sessions (`--session <id prefix>`). Pass these options to every `measure.mjs` call. The script is `${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs`.

## Scope: period or one run

- **Default: the period** (the options above). Full report.
- **"This run", "this session", "цей прогін", "ця сесія"** (a skill, subagent or pipeline that just finished in this conversation): measure only `--session ${CLAUDE_SESSION_ID}`, then add what you saw yourself in the conversation (catalogue group G, and what the author had to correct). Short report in chat: findings and fixes only.

## Compare before/after

When the user asks to compare before and after a change, measure the two periods and put the numbers side by side in the Summary. `cost` runs the default measurement over each period (`--since`/`--until`) and compares the cost per day and the signals. `issues` runs `--agents --compare YYYY-MM-DD..YYYY-MM-DD` (the earlier window) for rework and first pass, and compares the number of mistakes per level from two `--issues` runs.

## Levels

Findings and fixes are split into **Critical**, **Important** and **Minor**. Nothing is dropped for being small: small items go to Minor, and a fix worth less than it costs to keep goes to Minor with that said. There is no limit on how many items a level holds. Each skill sets its own thresholds. Every report names the 1–2 fixes to do first in its Summary.

## Keep the review cheap

- Never read raw `.jsonl` transcripts with Read, cat or grep: one session is megabytes. Use the script's modes; if something is missing, add a mode to the script rather than reading transcripts by hand.
- When the user wants a quick look, skip the items marked **Read** in the catalogue and name them under Limits instead.

## Report

Fill [report-template.md](report-template.md) for the skill. Every fact carries its number; every fix names the file and the edit. Keep a finding only when it names at least one session id and a number from the script (or, for a **Read** item, the quoted message or line).

Save the period report where the project's instructions put reports (for example `docs/superpowers/reports/…`); without such a place, give it in chat. A one-run review goes in chat.

When an earlier report of this kind sits where the project keeps reports, compare with it in the Summary: cost per day, the top signals, and whether the fixes it proposed show in the numbers.

Last, measure what the review itself cost and put it under Limits:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --session ${CLAUDE_SESSION_ID} --days 1 --total
```

Before asking, give a short summary in chat, even when the full report went to a file (the question dialog hides what is above it): per group (Cost, Issues), the counts of Critical, Important and Minor, then one line per Critical and Important item (what happened, how often or how much, the fix) and the Minor items as one line, with the link to the saved report.

Then ask the user which fixes to apply (multi-select). Make no changes before that.

## Do not propose

- Loosening rules on deleting, publishing or permissions.
- Edits to vendored or third-party skills and plugins (suggest them upstream).
- Generic advice ("write shorter prompts") without a concrete edit and a number.

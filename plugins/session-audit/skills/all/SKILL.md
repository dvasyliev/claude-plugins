---
name: all
description: Use when the user asks for a full audit of their Claude Code sessions: cost, the agent's mistakes and subagent rework together in one report (повний аудит сесій, все разом, ретро за тиждень).
---

# All: cost, issues and rework in one report

First read [common rules](${CLAUDE_PLUGIN_ROOT}/references/common.md). Then read the three skills and run each one's procedure for the same period and project, in this order:

1. [cost](${CLAUDE_PLUGIN_ROOT}/skills/cost/SKILL.md): the "sessions over a period" mode, steps 1–2.
2. [issues](${CLAUDE_PLUGIN_ROOT}/skills/issues/SKILL.md): steps 1–3. Start its batch subagents first and run the cost measuring while they work.
3. [rework](${CLAUDE_PLUGIN_ROOT}/skills/rework/SKILL.md): steps 1–2.

Each skill keeps its own thresholds for the levels. Write one report with the `all` layout of [report-template.md](${CLAUDE_PLUGIN_ROOT}/references/report-template.md): Summary (one line per group, then "Do first": the 1–2 most valuable Critical fixes across groups), Cost, Issues, Rework, and one Limits. Then the closing steps of the common rules, once: measure the review's own cost, ask which fixes to apply.

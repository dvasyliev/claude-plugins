---
name: all
description: Use when the user wants the full audit of Claude Code sessions in one report: cost and mistakes together (повний аудит сесій, все разом, вартість і помилки).
argument-hint: "[--sessions all|this] [--days N]"
---

# All: cost and issues in one report

First read [common rules](${CLAUDE_PLUGIN_ROOT}/references/common.md): period or one-run scope, before/after compare, levels, report, cost of the review itself. Then read [the cost skill](${CLAUDE_PLUGIN_ROOT}/skills/cost/SKILL.md) and [the issues skill](${CLAUDE_PLUGIN_ROOT}/skills/issues/SKILL.md) and follow their steps; nothing is copied here. The options (`--sessions all|this`, `--days N`) and the before/after compare apply to both parts.

## Order

1. Run the issues steps 1 and 2 first: measure with `--issues`, start the readers its `Read:` line names (subagents all in parallel), and do not wait for them.
2. While they run, do the issues rework step (3) and the whole cost skill (measure, judge).
3. When the batches return, merge them (issues steps 4–5).

The decisions log of the common rules applies to the whole report: read it before judging (cost step 2, issues step 4), challenge each finding, and write the entries after the author picks.

## Report

One report from the `all` layout of [report-template.md](${CLAUDE_PLUGIN_ROOT}/references/report-template.md), then the closing steps of the common rules once (the review's own cost, which fixes to apply).

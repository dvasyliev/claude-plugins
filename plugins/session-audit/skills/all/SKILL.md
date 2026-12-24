---
name: all
description: Use when the user wants the full audit of Claude Code sessions in one report and one improvement plan: cost, mistakes, manual work and the state of the instructions together (повний аудит сесій, все разом, один план покращень).
argument-hint: "[--sessions all|this] [--days N]"
---

# All: one improvement plan from four audits

First read [common rules](${CLAUDE_PLUGIN_ROOT}/references/common.md): period or one-run scope, before/after compare, levels, decisions log, report, cost of the review itself. Then read the four skills and follow their steps; nothing is copied here: [cost](${CLAUDE_PLUGIN_ROOT}/skills/cost/SKILL.md), [issues](${CLAUDE_PLUGIN_ROOT}/skills/issues/SKILL.md), [babysit](${CLAUDE_PLUGIN_ROOT}/skills/babysit/SKILL.md), [doctor](${CLAUDE_PLUGIN_ROOT}/skills/doctor/SKILL.md). The options and the before/after compare apply to every part except `doctor`, which reads the instructions as they are now.

## Order

The main session only starts, merges and judges. Read the decisions log first.

1. Measure the messages once ([reading.md](${CLAUDE_PLUGIN_ROOT}/references/reading.md) step 1), and run the `doctor` script.
2. Start everything at once, in parallel:
   - the message readers, each returning **both** sets, mistakes and manual work;
   - one Sonnet subagent for the whole `cost` skill: give it the path of its SKILL.md, the options, and the absolute plugin root and this session's id to put in place of `${CLAUDE_PLUGIN_ROOT}` and `${CLAUDE_SESSION_ID}` in the files it reads (a file read this way is not filled in; the same goes for the message readers); it returns the findings tables with their facts and session ids, no report file;
   - the `doctor` readers, and its built-in checks.
3. While they run, do the issues rework step (`--agents`).
4. When they return, verify and judge each part by its own skill.

## Merge

One cause seen by several parts is **one** item: a correction, the nudge after it, the cost of the rework and the contradicting rule behind them are one line with one fix, naming the parts that saw it. Challenge every item against the decisions log: what the author rejected before is not proposed again. Level of a merged item: the highest of its parts.

## Report

One report from the `all` layout of [report-template.md](${CLAUDE_PLUGIN_ROOT}/references/report-template.md): one Critical, Important and Minor list, each item with the fix, the file and the expected benefit, then the order to carry the fixes out. Then the closing steps of the common rules once.

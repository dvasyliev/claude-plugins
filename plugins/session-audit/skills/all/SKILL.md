---
name: all
description: Use when the user wants the full audit of Claude Code sessions in one report and one improvement plan: cost, mistakes, manual work and the state of the instructions together (повний аудит сесій, все разом, один план покращень).
argument-hint: "[--sessions all|this] [--days N]"
---

# All: one improvement plan from four audits

First read [common rules](${CLAUDE_PLUGIN_ROOT}/references/common.md): period or one-run scope, before/after compare, levels, decisions log, report, cost of the review itself. Then read the four skills and follow their steps; nothing is copied here: [cost](${CLAUDE_PLUGIN_ROOT}/skills/cost/SKILL.md), [issues](${CLAUDE_PLUGIN_ROOT}/skills/issues/SKILL.md), [babysit](${CLAUDE_PLUGIN_ROOT}/skills/babysit/SKILL.md), [doctor](${CLAUDE_PLUGIN_ROOT}/skills/doctor/SKILL.md). The options and the before/after compare apply to every part except `doctor`, which reads the instructions as they are now.

## Order

The main session starts, investigates, merges and judges. Read the decisions log first, and follow the "Coverage" checklist of the common rules through these steps.

1. Measure the messages once ([reading.md](${CLAUDE_PLUGIN_ROOT}/references/reading.md) step 1), write the coverage table, and run the `doctor` script.
2. Start everything at once, in parallel:
   - the message readers, each returning **both** sets, mistakes and manual work;
   - one Opus subagent for the whole `cost` skill, without its report and closing steps: give it the path of its SKILL.md, the coverage table, the options, and the absolute plugin root to put in place of `${CLAUDE_PLUGIN_ROOT}` in the files it reads (a file read this way is not filled in; the same goes for the message readers); it returns a verdict for every `signal`, `type` and `run` row of the coverage table, and the findings tables with their facts and session ids;
   - the `doctor` readers, and its built-in checks.
3. While they run, do the issues rework step for every `rework` row of the coverage table, and start the second look.
4. When they return, verify and judge each part by its own skill. Investigate yourself every row that came back without a verdict.

## Merge

One cause seen by several parts is **one** item: a correction, the nudge after it, the cost of the rework and the contradicting rule behind them are one line with one fix, naming the parts that saw it. Different mistakes stay apart, even in one session. Challenge every item against the decisions log: what the author rejected before is not proposed again. Level of a merged item: the highest of its parts.

## Report

One report from the `all` layout of [report-template.md](${CLAUDE_PLUGIN_ROOT}/references/report-template.md): one Critical, Important and Minor list, each item with the fix, the file and the expected benefit, then the order to carry the fixes out. Then the closing steps of the common rules once.

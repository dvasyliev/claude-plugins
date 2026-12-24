---
name: babysit
description: Use when the user wants to babysit the agent less - asks what they do by hand that the agent could do itself, why they keep writing "continue" or "is it done?", which questions they always answer yes to, what they repeat or dictate step by step (що я роблю вручну, менше няньчити агента, постійно пишу продовжуй, зайві питання, диктую кроки, перевіряю за агентом).
argument-hint: "[--sessions all|this] [--days N]"
---

# Babysit: manual work of the author that can go away

First read [common rules](${CLAUDE_PLUGIN_ROOT}/references/common.md): period or one-run scope, levels, decisions log, report, cost of the review itself.

Not mistakes (that is `issues`): the work the author did by hand that was not needed.

## 1. Read

Follow [reading.md](${CLAUDE_PLUGIN_ROOT}/references/reading.md) with the **manual work** set.

## 2. Judge each item

Group J of [the catalogue](${CLAUDE_PLUGIN_ROOT}/references/catalogue.md). Merge across sessions, then per item find the cause, one of: a missing rule; a rule that exists and did not fire; a question the agent did not need to ask; a missing script or check. Grep the project's instructions before choosing.

Give **one** fix: a rule in the skill at that step, a script, a hook, an allow rule for a read-only call, or "do not ask about this any more" (in the file that makes the agent ask).

Never propose removing a question about something irreversible, paid beyond the plan, publishing, deleting or taste, however often the answer was yes. Such items are not findings.

Verify every item against its source before showing it: `measure.mjs --steps <id> --around "<words of the message>"`. A message that was new information, a change of mind or an answer the agent could not have known is not manual work: drop it.

## 3. Levels

- **Critical**: 5+ times, or in 3+ sessions.
- **Important**: 2–4 times.
- **Minor**: once, only with a clear fix.

## 4. Report

The Babysit template of [report-template.md](${CLAUDE_PLUGIN_ROOT}/references/report-template.md), then the closing steps of the common rules.

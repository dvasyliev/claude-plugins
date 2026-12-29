---
name: issues
description: Use when the user asks what mistakes the agent made, what they had to correct or repeat, which rules the agent broke, what calls they rejected, how much work was redone, how good subagents are (first-pass review verdicts, rounds), or wants a change compared before/after by mistakes (помилки агента, виправлення, що я повторював, порушені правила, відхилені виклики, переробки, якість субагентів, перший прохід рев'ю, порівняти до і після).
argument-hint: "[--sessions all|this] [--days N]"
---

# Issues: every mistake caught, by the author or by a reviewer

First read [common rules](${CLAUDE_PLUGIN_ROOT}/references/common.md): period or one-run scope, before/after compare, levels, report, cost of the review itself. This skill covers every mistake of the agents: the ones the author had to catch (across all sessions of the period, not a sample) and the ones reviewers caught (rework). All go into one Critical/Important/Minor list.

## 1–2. Read the author's messages

Follow [reading.md](${CLAUDE_PLUGIN_ROOT}/references/reading.md) with the **mistakes** set.

## 3. Measure rework (what reviewers caught)

In the main session, while the batches run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --agents [--task-key <regex>] [--compare YYYY-MM-DD..YYYY-MM-DD] [same --sessions and period options]
```

It prints, per subagent type: tasks, rework share of cost, first pass, rounds per task and the top rework tasks. Then, for each `rework` row of the coverage table ("Coverage" in the common rules), write its FAIL reports to a file. The command prints the file's size: under 15k tokens read it yourself, over that a Sonnet subagent reads it and returns the counted reasons. Find what the writer could have known:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --fails <type> --out <file> [same --sessions and period options]
```

Catalogue D8 (much rework) and D9 (low first pass). A re-run the author asked for is not a failure.

## 4. Merge and set the level

Merge the same mistake across sessions into one item with its count and session ids. Then read the decisions log and challenge each item before showing it ("Decisions log" in the common rules): a mistake dated before its entry's `fixed` date is dropped, one after it is reported as "the fix did not work", and one that a rule or a later fix already covers (checked by date) goes under "already covered", never as a fix. Levels:

- **Critical**: the author said the same thing 2+ times (in one or several sessions), even if they never said "fix it"; or the mistake broke, deleted or published something, or wasted a paid step; or the agent broke a written rule (CLAUDE.md, `.claude/rules/`, skills, agent files) and that did real harm or cost: work redone, money or time lost, the author had to stop it; or a subagent type has a first pass under 60% over 5+ tasks, or a rework share of 30% or more of its cost, and its writer instructions lack the rule the reviewer keeps failing it on.
- **Important**: corrected once; or a written rule broken without such harm; or the agent repeated the same mistake itself 2+ times (the same failing command, the same rejected approach); or a subagent type has a first pass of 60–80%, or a rework share of 15–30%.
- **Minor**: answer format, language, style, wording; the rest of the rework.

Every item names at least one session id and the quoted message (or, for rework, the type, its numbers and a FAIL report). Every Critical item gets a fix, proposed as mandatory: a sentence in the skill, agent or rule at the step where it applies (for rework, in the writer's instructions), or a check or hook when a tool can enforce it (catalogue E3). Important and Minor items get a fix when one is clear.

## 5. Before/after

When the user asks to compare a change: run steps 1–4 for the period before and the period after (rework through `--compare`), and put in the Summary the rework share and first pass of each affected type and the number of mistakes per level, before and after.

## 6. Report

The Issues template of [report-template.md](${CLAUDE_PLUGIN_ROOT}/references/report-template.md), in chat unless the user asks for a file, then the closing steps of the common rules.

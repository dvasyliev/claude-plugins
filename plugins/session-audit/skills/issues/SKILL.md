---
name: issues
description: Use when the user asks what mistakes the agent made, what they had to correct or repeat, which rules the agent broke, what calls they rejected, how much work was redone, how good subagents are (first-pass review verdicts, rounds), or wants a change compared before/after by mistakes (помилки агента, виправлення, що я повторював, порушені правила, відхилені виклики, переробки, якість субагентів, перший прохід рев'ю, порівняти до і після).
argument-hint: "[--sessions all|this] [--days N]"
---

# Issues: every mistake caught, by the author or by a reviewer

First read [common rules](${CLAUDE_PLUGIN_ROOT}/references/common.md): period or one-run scope, before/after compare, levels, report, cost of the review itself. This skill covers every mistake of the agents: the ones the author had to catch (across all sessions of the period, not a sample) and the ones reviewers caught (rework). All go into one Critical/Important/Minor list.

## 1. Measure the author's corrections

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --issues [--out <file>] [--sessions all|this] [--days 1 | --since <date> --until <date>]
```

The script writes the full output to a file (`--out`, else a new folder in the OS temp dir) and prints only: a `Total:` line (sessions, author messages, rejections, repeated errors, ~tokens), a `File:` line (the path), a `Read:` line (who reads the file) and one `batch N: <first id8>..<last id8>[ part i/n], lines <from>-<to>, M author messages (~Xk tokens)` line per batch of about 30k tokens, made of whole sessions; a session bigger than that is cut into parts. In the file, per session (`<id8> <project>: <first prompt>`): every author message with its time (cut to 500 chars), and before it an `after:` line with the agent's last tool call (or `text reply only`); a message whose words repeat an earlier one ends with `(similar to <id8> [time])`; then every tool call the user rejected (tool, input head, and the user's reason when they gave one) and tool errors whose first line repeats 2+ times in the session. Sessions with no author message beyond the first are skipped.

## 2. Read every message

Who reads is the script's `Read:` line: the main session itself for a small file (no subagent costs less), one Sonnet subagent for the whole file, or one Sonnet subagent per batch, all in parallel. A subagent Reads only its line range (`offset` and `limit`); every reader also reads the project's instruction files to check rules against (CLAUDE.md, `.claude/rules/`, the skills and agent files the sessions used).

The task for each reader: mark **every** author message in its range as `correction` (the author corrects, repeats or rejects what the agent did), `task` (new work or an answer to the agent's question) or `ok`. Return the count of each mark, and one item per correction, rejection or repeated error: the catalogue kind (group I of [the catalogue](${CLAUDE_PLUGIN_ROOT}/references/catalogue.md)), session id, the quoted message (or the rejection or the error), what the agent did wrong (the `after:` line says what it had just done), and the rule it broke if one exists. A `similar to` mark is a hint, not a verdict: a repeated command ("continue", a `make` line) is a `task`. Text only, no dumps.

The main session checks that the marks of each reader add up to the batch's `author messages`; a range that does not add up is read again by a new reader. Then it merges the lists.

## 3. Measure rework (what reviewers caught)

In the main session, while the batches run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --agents [--task-key <regex>] [--compare YYYY-MM-DD..YYYY-MM-DD] [same --sessions and period options]
```

It prints, per subagent type: tasks, rework share of cost, first pass, rounds per task, the top rework tasks and the FAIL reports. Read 2–3 FAIL reports of the worst types to find what the writer could have known. Catalogue D8 (much rework) and D9 (low first pass). A re-run the author asked for is not a failure.

## 4. Merge and set the level

Merge the same mistake across sessions into one item with its count and session ids. Then read the decisions log and challenge each item before showing it ("Decisions log" in the common rules): a mistake dated before its entry's `fixed` date is dropped, one after it is reported as "the fix did not work", and one that a rule already covers (checked by the rule's date) goes under "already covered", never as a fix. Levels:

- **Critical**: the author said the same thing 2+ times (in one or several sessions), even if they never said "fix it"; or the agent broke a rule already written in the project's instructions (CLAUDE.md, `.claude/rules/`, skills, agent files); or the mistake broke, deleted or published something, or wasted a paid step; or a subagent type has a first pass under 60% over 5+ tasks, or a rework share of 30% or more of its cost, and its writer instructions lack the rule the reviewer keeps failing it on.
- **Important**: corrected once; or the agent repeated the same mistake itself 2+ times (the same failing command, the same rejected approach); or a subagent type has a first pass of 60–80%, or a rework share of 15–30%.
- **Minor**: answer format, language, style, wording; the rest of the rework.

Every item names at least one session id and the quoted message (or, for rework, the type, its numbers and a FAIL report). Every Critical item gets a fix, proposed as mandatory: a sentence in the skill, agent or rule at the step where it applies (for rework, in the writer's instructions), or a check or hook when a tool can enforce it (catalogue E3). Important and Minor items get a fix when one is clear.

## 5. Before/after

When the user asks to compare a change: run steps 1–4 for the period before and the period after (rework through `--compare`), and put in the Summary the rework share and first pass of each affected type and the number of mistakes per level, before and after.

## 6. Report

The Issues template of [report-template.md](${CLAUDE_PLUGIN_ROOT}/references/report-template.md), in chat unless the user asks for a file, then the closing steps of the common rules.

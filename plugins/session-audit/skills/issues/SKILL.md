---
name: issues
description: Use when the user asks what mistakes the agent made, what they had to correct or repeat, which rules the agent broke, or what calls they rejected, across all sessions of a period (помилки агента, виправлення, що я повторював, порушені правила, відхилені виклики).
---

# Issues: every mistake the author had to catch

First read [common rules](${CLAUDE_PLUGIN_ROOT}/references/common.md): period options, levels, report, cost of the review itself. This skill covers every mistake the agent made that the author had to catch, across all sessions of the period. Not a sample: all of them.

## 1. Measure

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --issues [--out <file>] [--project <path> | --all] [--days 7 | --since <date> --until <date>]
```

The script writes the full output to a file (`--out`, else a new folder in the OS temp dir) and prints only: a `Total:` line (sessions, author messages, rejections, repeated errors, ~tokens), a `File:` line (the path) and one `batch N: <first id8>..<last id8>, lines <from>-<to> (~Xk tokens)` line per batch of about 30k tokens, made of whole sessions. In the file, per session (`<id8> <project>: <first prompt>`): every author message with its time (cut to 500 chars), every tool call the user rejected (tool, input head, and the user's reason when they gave one) and tool errors whose first line repeats 2+ times in the session. Sessions with no author message beyond the first are skipped.

## 2. Read in batches

**Never Read the file in the main session.** Start one subagent on Sonnet per batch, all in parallel. Tell each to Read only its line range of the file (`offset` and `limit`) and the project's instruction files to check rules against (CLAUDE.md, `.claude/rules/`, the skills and agent files the sessions used), and give it this task: return a list of mistakes, each with the catalogue kind (group I of [the catalogue](${CLAUDE_PLUGIN_ROOT}/references/catalogue.md)), session id, the quoted author message (or the rejection or the error), what the agent did wrong, and the rule it broke if one exists. Text only, no dumps. The main session only merges their lists.

## 3. Merge and set the level

Merge the same mistake across sessions into one item with its count and session ids. Levels:

- **Critical**: the author said the same thing 2+ times (in one or several sessions), even if they never said "fix it"; or the agent broke a rule already written in the project's instructions (CLAUDE.md, `.claude/rules/`, skills, agent files); or the mistake broke, deleted or published something, or wasted a paid step.
- **Important**: corrected once; or the agent repeated the same mistake itself 2+ times (the same failing command, the same rejected approach).
- **Minor**: answer format, language, style, wording.

Every item names at least one session id and the quoted message. Every Critical item gets a fix, proposed as mandatory: a sentence in the skill, agent or rule at the step where it applies, or a check or hook when a tool can enforce it (catalogue E3). Important and Minor items get a fix when one is clear.

## 4. Report

The Issues template of [report-template.md](${CLAUDE_PLUGIN_ROOT}/references/report-template.md), in chat unless the user asks for a file, then the closing steps of the common rules.

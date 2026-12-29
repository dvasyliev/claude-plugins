# Reading the author's messages

Shared by `issues` (mistakes), `babysit` (manual work) and `all` (both in one pass: never read the messages twice).

## 1. Measure

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --issues [--out <file>] [--sessions all|this] [--days 1 | --since <date> --until <date>]
```

The script writes the full output to a file (`--out`, else a new folder in the OS temp dir) and prints only: a `Total:` line (sessions, author messages, rejections, repeated errors, ~tokens), a `File:` line, a `Read:` line (who reads the file) and one `batch N: … lines <from>-<to>, M author messages (~Xk tokens)` line per batch of about 30k tokens, made of whole sessions; a bigger session is cut into parts.

In the file, per session (`<id8> <project>: <first prompt>`):

- every author message with its time (cut to 500 chars); a message whose words repeat an earlier one ends with `(similar to <id8> [time])`;
- before it, `after:` (the agent's last tool call, or `text reply only`) and, for a short message, `said:` (the end of what the agent said);
- `ASKED: <question> -> <answer>` for every question dialog the author answered, with `(first option)` when they took the first one;
- every tool call the author rejected (with their reason) and tool errors whose first line repeats 2+ times.

## 2. Read every message

Who reads is the script's `Read:` line: the main session for a small file, one Sonnet subagent for the whole file, or one Sonnet subagent per batch, all in parallel. A subagent Reads only its line range (`offset` and `limit`); every reader also reads the project's instruction files to check rules against (CLAUDE.md, `.claude/rules/`, the skills and agent files the sessions used).

The reader's task carries the mark sets the calling skill needs:

**Mistakes** (`issues`, `all`). Mark **every** author message in the range as `correction` (the author corrects, repeats or rejects what the agent did), `task` (new work or an answer to the agent's question) or `ok` (an approval, thanks or remark that asks for no work and corrects nothing). One item per correction, rejection or repeated error: the catalogue kind (group I of [the catalogue](catalogue.md)), session id, the quoted message (or the rejection or error), what the agent did wrong (`after:` says what it had just done) and the rule it broke if one exists.

**Manual work** (`babysit`, `all`). One item per place where the author did by hand what the agent or a script could have done (group J of [the catalogue](catalogue.md)): kind, session id, time, the quoted message or `ASKED:` line, what the agent had just done, and one proposed fix. For J2 also report every `ASKED:` line of that kind with a different answer: without all of them "always yes" cannot be judged. This is not about mistakes: the same message can be in both sets, or in one.

For both sets:

- The author choosing what runs next, or asking for prompts for other sessions, is their own decision: mark it `task`, never a mistake or manual work, and return the count of such messages.
- A line starting `not the author:` was written by an agent or a script: context only, not marked or counted.
- A session another agent started in a terminal (`hc run claude "<prompt>"`) begins with a message that looks like the author's: judge it by its wording.
- A `similar to` mark is a hint, not a verdict. Text only, no dumps.

The main session checks that the message marks of each reader add up to the batch's `author messages` (for `babysit` alone: that the reader says it read the whole range); a range that does not add up is read again by a new reader. Then it merges the lists: the same thing in different batches or sessions is one item with its count, which is where J3 (the same request again) shows.

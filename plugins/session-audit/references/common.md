# Common rules of the session-audit skills

Read this first. Every skill (`cost`, `issues`, `babysit`, `doctor`, `all`) follows it. A script measures; you judge. Change nothing until the user picks.

Claude Code's own `/usage` (which skills, subagents, plugins and MCP servers used the plan's limit, over 24 h or 7 days), `/insights` (an HTML report of the last month) and `/context` (the current context) show how much. These skills add why, per session, and what to change. When the user only asks how much of the limit is left or went where, point them to `/usage` instead.

## Options

Always the current project (with its worktrees and subfolders): its fixes go into its own rules and its own decisions log, so other projects are audited from their own folder. Two options, given after the command (`/session-audit:all --days 7`) or in words; pass them to every `measure.mjs` call. The script is `${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs`.

- `--sessions all` (default): every session of the period.
- `--sessions this` ("this run", "this session", "цей прогін", "ця сесія"): only the session the audit runs in, whole, from its first message; the period is ignored.
- `--days N` (default `1`): the period for `--sessions all`. A dated window or a before/after compare uses `--since YYYY-MM-DD --until YYYY-MM-DD` instead.

## Scope: period or one run

- **`--sessions all`**: full report.
- **`--sessions this`** (usually a skill, subagent or pipeline that just finished in this conversation): add what you saw yourself in the conversation (catalogue group G, and what the author had to correct). Short report in chat: findings and fixes only.

## Compare before/after

When the user asks to compare before and after a change, measure the two periods and put the numbers side by side in the Summary. `cost` runs the default measurement over each period (`--since`/`--until`) and compares the cost per day and the signals. `issues` runs `--agents --compare YYYY-MM-DD..YYYY-MM-DD` (the earlier window) for rework and first pass, and compares the number of mistakes per level from two `--issues` runs.

## Levels

Findings and fixes are split into **Critical**, **Important** and **Minor**. Nothing is dropped for being small: small items go to Minor, and a fix worth less than it costs to keep goes to Minor with that said. There is no limit on how many items a level holds. Each skill sets its own thresholds. Every report names the 1–2 fixes to do first in its Summary.

## Decisions log

A log kept outside any git repo: `~/.claude/session-audit/<project>/decisions.md`, where `<project>` is the audited project's folder name (for example `my-project`). Create the folder when it is missing. It remembers what earlier audits found and what the author decided, so a fixed mistake is not reported again.

1. **Before judging**, read the log (when it exists). A mistake or signal dated before the `fixed` date of a log entry for the same issue is not reported again. One that happens after the fix date is reported as "the fix did not work", naming the entry.
2. **Challenge every finding before showing it.** Check whether a rule, skill line or check already covers it (grep the project's CLAUDE.md and `.claude/`), and compare that rule's date (`git log -S`) with the dates of the mistake. Covered and not recurring after the rule's date = "already covered": one short line under it in the report, never proposed as a fix. Also check whether a model or agent choice the finding questions was deliberate (frontmatter comment, orchestrator rule, an earlier report) before proposing to change it. (The 2026-12-12 audit marked 6 items critical that rules written 10–11 Dec already covered.)
3. **Only Critical and Important findings are proposed for fixing by default.** A Minor or cost item is proposed only with a concrete saving, checked against rule 2. Before proposing a Critical or Important fix, investigate it rather than guess: in up to 3–5 of the sessions behind it, the main session reads what the agent actually did (`measure.mjs --steps <id> --around "<words of the author's message>"`; no subagents, the judgment stays here) and checks what the agent verified before it said done, whether it had the rule it broke, and whether the fix would have removed that step. A quick look skips this, like the **Read** items. A fix still resting on "this may be the cause" or on a saving not traced to real steps is investigated further until it is confirmed or dropped, never proposed as a guess. Every proposed fix says why the rules already there did not stop the mistake; when a rule already forbids it, the fix is a stronger check, not the same sentence again. (The 2026-12-12 audit proposed two fixes on guessed causes and savings, and the author dropped both.)
4. **After the author picks**, write one entry per finding shown, including the ones the author left unpicked (`question`) and the "already covered" ones.
5. **After fixing**, set the entry's status to `fixed <date> <commit>`, or `not done: <why>`.

Entry format, one `##` per entry:

```markdown
## <ID> <title>
- Audit: <date>, level <Critical|Important|Minor|Cost>
- Decision: <fix|skip|already covered|question>
- Why: <1–2 plain sentences: why it needs fixing or not>
- Touches: <file or rule>
- Status: <open | fixed YYYY-MM-DD <commit> | not done: <why>>
```

## Keep the review cheap

- Never read raw `.jsonl` transcripts with Read, cat or grep: one session is megabytes. Use the script's modes; if something is missing, add a mode to the script rather than reading transcripts by hand.
- When the user wants a quick look, skip the items marked **Read** in the catalogue and name them under Limits instead.

## Report

Fill [report-template.md](report-template.md) for the skill. Every fact carries its number; every fix names the file and the edit. Keep a finding only when it names at least one session id and a number from the script (or, for a **Read** item, the quoted message or line). A `doctor` finding has no session: its `file:line` is the evidence.

Save the period report where the project's instructions put reports (for example `docs/superpowers/reports/…`); without such a place, give it in chat. A one-run review goes in chat.

When an earlier report of this kind sits where the project keeps reports, compare with it in the Summary: cost per day, the top signals, and whether the fixes it proposed show in the numbers.

Last, measure what the review itself cost and put it under Limits:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --session ${CLAUDE_SESSION_ID} --days 1 --total
```

Before asking, give a short summary in chat, even when the full report went to a file (the question dialog hides what is above it): per group (Cost, Issues, Babysit, Doctor; one list for `all`), the counts of Critical, Important and Minor, then one line per Critical and Important item (what happened, how often or how much, the fix) and the Minor items as one line, with the link to the saved report.

Then ask the user which fixes to apply (multi-select). Make no changes before that. After the answer, write the decisions log entries (see "Decisions log"); after the fixes, set their status.

## Do not propose

- Loosening rules on deleting, publishing or permissions. The one exception: an allow rule for a read-only call the author approved every time.
- Edits to vendored or third-party skills and plugins (suggest them upstream).
- Generic advice ("write shorter prompts") without a concrete edit and a number.

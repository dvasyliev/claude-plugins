# Common rules of the session-audit skills

Read this first. Every skill (`cost`, `issues`, `babysit`, `doctor`, `all`) follows it. A script measures; you judge. Change nothing until the user picks.

Claude Code's own `/usage` (which skills, subagents, plugins and MCP servers used the plan's limit, over 24 h or 7 days), `/insights` (an HTML report of the last month) and `/context` (the current context) show how much. These skills add why, per session, and what to change. When the user only asks how much of the limit is left or went where, point them to `/usage` instead.

## Options

Always the current project (with its worktrees and subfolders): its fixes go into its own rules and its own decisions log, so other projects are audited from their own folder. Two options, given after the command (`/session-audit:all --days 7`) or in words; pass them to every `measure.mjs` call. The script is `${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs`. A file of this plugin read by its path keeps `${CLAUDE_PLUGIN_ROOT}` unfilled: put there the folder that holds `references/`.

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
2. **Challenge every finding before showing it**, against what was done after its evidence:
   - Rules: grep the project's CLAUDE.md and `.claude/` for a rule, skill line or check that covers it, and compare its date (`git log -S`) with the dates of the mistake.
   - Fixes: `git log --since=<date of the latest evidence> -- <files involved>`, code and scripts included. Say in the finding what you found.
   - Covered or fixed, and not back since: "already covered", one short line in the report, never proposed as a fix.
   - A model or agent choice the finding questions may be deliberate (frontmatter comment, orchestrator rule, an earlier report): check before proposing to change it.
3. **Every finding with a clear fix is proposed**, Minor ones too, after rule 2. Before proposing a fix, investigate it:
   - Take 3–5 cases spread over the signal (the biggest, a middle one, the smallest), not only the biggest; all of them when there are fewer.
   - Read what the agent did (`measure.mjs --steps <id> --around "<words of the author's message>"`, `--steps <id>#<n>` for a run): what it verified before it said done, whether it had the rule it broke, whether the fix would have removed that step. A quick look skips this, like the **Read** items.
   - A cause these steps do not show is written as a supposition, with what would prove it; no fix and no saving rests on it.
   - Every proposed fix says why the rules already there did not stop the mistake; when a rule already forbids it, the fix is a stronger check, not the same sentence again.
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

## Coverage

A finding left out in silence is the worst fault of an audit: the user takes a short list for a clean project. So every flagged thing gets a verdict, and a script checks it.

Copy this checklist and tick it off:

```
- [ ] 1. Coverage table written before judging
- [ ] 2. Every row investigated and judged
- [ ] 3. Second look done, its findings checked
- [ ] 4. Report saved with the filled table
- [ ] 5. coverage.mjs prints "Coverage: complete"
```

`cost` adds `--part cost`, `issues` adds `--part issues`, `all` takes both. `babysit` and `doctor` have no table: they do only step 3.

### Step 1. Write the table before judging

Use the same dates (`--since`/`--until`) in every call of the audit, so the numbers do not move. With `--sessions this`, pass that instead.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --coverage <file> [--part cost|issues] <period>
```

### Step 2. Judge every row

The verdict is one of these words, in English in any report:

| Verdict | When | Why column |
|:--|:--|:--|
| `finding <N>` | it is a problem: item N of the report | may stay empty |
| `no problem` | checked, and it is meant to be so | the rule or the fact that shows it |
| `covered` | a rule or a later fix already covers it (Decisions log, rule 2) | the rule or commit and its date |
| `unclear` | investigated, cause still not known | what was read and what is missing |

- For a `run` row: read what the run did (`--steps <id>#<n>`, the row's key) and say why it cost that much.
- For a `rework` row: read the failed reports (`--fails <type> --out <file>`), count the reasons, compare the top ones with the writer's instructions. One type never answers for another.
- For the `messages` row: leave the verdict empty and write `<N> corrections, <N> tasks, <N> ok` under Why. The sum is all messages.
- If nothing was read: `unclear` is not allowed, investigate first.
- If the saving is small: it is a Minor finding, never `no problem`.

### Step 3. Get a second look

1. Start one subagent on Opus.
2. Give it the coverage table, the `--issues` file, the decisions log and the paths of the project's instructions. Never your findings.
3. It returns every problem it sees, with its evidence.
4. Check each one you do not have. Add it, or name it under Limits with the reason it was dropped.

### Steps 4–5. Save and check

Save the report with the filled table as its Coverage section, then run the check. Fix what it prints and run it again:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/coverage.mjs" <file> <report.md>
```

Before `Coverage: complete`, the audit is not finished and nothing is summed up in chat.

### Items and parts

- Each correction by the author is its own item. Merge two only when they are the same mistake, never because they are about the same task, file or hour.
- If a part did not run (a skill, a batch, a check): name it in the first line of the chat summary, not only under Limits.

## Keep the review cheap

- Save on reading, never on judging: an audit that misses findings costs more than it saves.
- Never read raw `.jsonl` transcripts with Read, cat or grep: one session is megabytes. Use the script's modes; if something is missing, add a mode to the script rather than reading transcripts by hand.
- Only when the user asks for a quick look, skip the items marked **Read** in the catalogue and name them under Limits instead.

## Report

Fill [report-template.md](report-template.md) for the skill. Every fact carries its number; every fix names the file and the edit. Keep a finding only when it names at least one session id and a number from the script (or, for a **Read** item, the quoted message or line). A `doctor` finding has no session: its `file:line` is the evidence.

Save the period report where the project's instructions put reports (for example `docs/superpowers/reports/…`); without such a place, give it in chat. A one-run review goes in chat.

When an earlier report of this kind sits where the project keeps reports, compare with it in the Summary: cost per day, the top signals, and whether the fixes it proposed show in the numbers.

Last, measure what the review itself cost and put it under Limits:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/measure.mjs" --session current --days 1 --total
```

Before asking, give a short summary in chat, even when the full report went to a file (the question dialog hides what is above it): per group (Cost, Issues, Babysit, Doctor; one list for `all`), the counts of Critical, Important and Minor, then one line per Critical and Important item (what happened, how often or how much, the fix) one short line per Minor item, how many coverage rows are `unclear`, and the link to the saved report.

Then ask the user which fixes to apply (multi-select): every item with a clear fix, small ones of one kind as one option. Make no changes before that. After the answer, write the decisions log entries (see "Decisions log"); after the fixes, set their status.

## Do not propose

- Loosening rules on deleting, publishing or permissions. The one exception: an allow rule for a read-only call the author approved every time.
- Edits to vendored or third-party skills and plugins (suggest them upstream).
- Generic advice ("write shorter prompts") without a concrete edit and a number.

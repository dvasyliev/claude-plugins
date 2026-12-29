# session-audit

Claude Code plugin that reviews your Claude Code sessions: where tokens, money and time go, and what to change to spend less.

Ask Claude "why did this week cost so much?" or run `/session-audit:cost`. Claude Code's own `/usage` and `/insights` show how much went where; this plugin adds why, per session, and what to change. A script reads the session transcripts Claude Code keeps in `~/.claude/projects/`, in one pass and without sending them anywhere. Claude then checks what it found against a catalogue of known problems and gives you a report with fixes ranked by how much they save.

## What it finds

- **Start context:** a big context before the first message, long work in Claude Desktop, MCP servers and tools loaded and never used, skills listed and never invoked, a long CLAUDE.md.
- **Context in a session:** frequent compaction, work near the context limit, the cache written again after a pause, a compaction or a model switch, big tool results, the same file read again and again, images in the main session.
- **The main session:** many small reads on an expensive model, long sessions that mix several tasks.
- **Subagents:** general-purpose agents where a narrower one fits, agents on Opus, agents started for a one-call check, many agents of one type, runaway runs, sessions where subagents are most of the cost.
- **Instructions that should be scripts:** scripts written anew in every session, the same commands over and over, rules a linter could check, browser work done by clicks.
- **Friction:** tool errors, permission denials, slow Stop hooks, wait loops.
- **Issues:** every mistake the agent made that you or a reviewer had to catch, across all sessions of the period: corrections, things you said more than once, rules from your instructions that the agent broke, mistakes it repeated itself, calls you rejected, and rework (the same subagent task run again and its cost, first-pass review verdicts, rounds per task, by subagent type).
- **Manual work (`babysit`):** what you did by hand that could go away: "continue" and "is it done?", approvals you always give, the same request in several sessions, steps you dictate one by one, checks you run for the agent.
- **Instructions (`doctor`):** references to files, sections, skills, agents, make and npm commands that do not exist, skill files nothing mentions, an agent's model that differs from the text, contradicting and duplicated rules, steps with no way out. It also runs Claude Code's `/skill-doctor` and `/doctor prompt-audit` and uses their result.

`cost`, `issues` and `babysit` can review a single run that just finished in the conversation (say "this run" or "this session"); `cost` and `issues` also compare before and after a change.

## What you get

You choose by choosing the skill: `cost`, `issues`, `babysit`, `doctor`, or `all`: one improvement plan from the four, where one cause seen by several is one item. The report comes from a fixed template. `cost`: summary, cost and shares, where tokens go, sessions, subagents, skills, cache, costliest responses and findings. `issues`: each mistake with your quoted message or the reviewer's verdict, the sessions and how often, and a short rework table per subagent type. Every report ends with fixes in three levels, Critical, Important and Minor (each with the file to change and the expected saving or why it matters). Nothing is dropped for being small; small items go to Minor. Claude saves the report where your project keeps reports, or gives it in chat, then asks which fixes to apply. It changes nothing before you pick.

For `issues` and `babysit`, the script writes every message you sent, your answers to question dialogs, every call you rejected and every repeated tool error of the period to a file. Subagents read it in batches (a small file the main session reads itself).

Decisions log: your choices are kept in `~/.claude/session-audit/<project>/decisions.md`, outside any git repo. The next audit reads it, so a fixed mistake is not reported again, a fix that did not work is called out, and findings already covered by a rule are listed in one line instead of proposed.

Costs are API list prices: on a subscription they show where usage goes, not what you pay. The report puts them next to the totals Claude Code itself records for the same sessions.

## Needs

- Node 22 or newer.

## Install

```bash
claude plugin marketplace add dvasyliev/claude-plugins
claude plugin install session-audit@dvasyliev
```

## Use

Five commands, each for the current project with its worktrees and subfolders:

- `/session-audit:cost`: money, time, context and cache of sessions.
- `/session-audit:issues`: every mistake the agent made that you or a reviewer had to catch, with rework and first-pass review verdicts of subagents.
- `/session-audit:babysit`: your manual work that can go away.
- `/session-audit:doctor`: the state of the project's instructions.
- `/session-audit:all`: all four in one plan.

All but `doctor` (it reads the instructions as they are now) take the same two options:

- `--sessions all` (default): every session of the last `--days N` days (default 1, so a daily run reads each session once).
- `--sessions this`: only the session you run it in, whole, from its first message; `--days` is ignored.

```text
/session-audit:all                    # every session of the last day
/session-audit:all --days 7           # of the last week
/session-audit:issues --sessions this # this session only
```

You can also just ask in words; Claude picks the matching skill.

- Name another selection in words: "last 14 days", "from 20 to 30 November", "this session".
- After a run: "review this run, what can be improved".
- Mistakes: "what did I have to correct this week", "what do I keep repeating".
- Rework (also `issues`): "how well do my agents do", "did the change to the reviewer on 1 December help". Per subagent type: cost and minutes per run, what rework costs (the same task run again), how often work passes review the first time (from `VERDICT: PASS|FAIL` or `<item>: PASS|FAIL` lines in the agent's report), and the same numbers for an earlier period side by side.

The script also runs on its own:

```bash
node scripts/doctor.mjs --root <project dir>   # broken references, unused skill files, model mismatches
node scripts/measure.mjs --days 14
node scripts/measure.mjs --sessions this
node scripts/measure.mjs --prompts <session id>
node scripts/measure.mjs --steps <session id> --around "<words of an author message>"   # what the agent did before and after it
node scripts/measure.mjs --steps <session id>#<n> --days 7   # the prompt and every call of a "run" row of the coverage table
node scripts/measure.mjs --help                              # every option; an unknown one is refused
node scripts/measure.mjs --sources --days 7   # $ per source of context: tool results, attachments, hooks, skill texts
node scripts/measure.mjs --issues --days 7   # writes a file, prints the total, who reads it and the batches
node scripts/measure.mjs --coverage coverage.md --days 7   # one row per flagged thing; coverage.mjs checks that the report judged them all
node scripts/measure.mjs --fails <reviewer type> --days 7   # the reports in which this reviewer failed something
node scripts/measure.mjs --agents --since 2026-12-01 --compare 2026-11-24..2026-11-30
```

# session-audit

Claude Code plugin that reviews your Claude Code sessions: where tokens, money and time go, and what to change to spend less.

Ask Claude "why did this week cost so much?" or run `/session-audit:review`. Claude Code's own `/usage` and `/insights` show how much went where; this plugin adds why, per session, and what to change. A script reads the session transcripts Claude Code keeps in `~/.claude/projects/`, in one pass and without sending them anywhere. Claude then checks what it found against a catalogue of known problems and gives you a report with fixes ranked by how much they save.

## What it finds

- **Start context:** a big context before the first message, long work in Claude Desktop, MCP servers and tools loaded and never used, skills listed and never invoked, a long CLAUDE.md.
- **Context in a session:** frequent compaction, work near the context limit, the cache written again after a pause, a compaction or a model switch, big tool results, the same file read again and again, images in the main session.
- **The main session:** many small reads on an expensive model, long sessions that mix several tasks.
- **Subagents:** general-purpose agents where a narrower one fits, agents on Opus, agents started for a one-call check, many agents of one type, runaway runs, sessions where subagents are most of the cost.
- **Instructions that should be scripts:** scripts written anew in every session, the same commands over and over, rules a linter could check, browser work done by clicks.
- **Agent quality:** rework (the same task run again) and its cost, first-pass review verdicts, rounds per task, by subagent type and before/after a change.
- **Friction:** tool errors, permission denials, slow Stop hooks, author corrections, wait loops.

It also reviews a single run that just finished in the conversation (a skill, a subagent, a pipeline) and says what to improve in it.

## What you get

A report from a fixed template: summary, cost and shares, where tokens go, sessions, subagents, skills, cache, costliest responses, findings by group, up to seven ranked fixes (each with the file to change and the expected saving) and the limits of the data. Claude saves it where your project keeps reports, or gives it in chat, then asks which fixes to apply. It changes nothing before you pick.

Costs are API list prices: on a subscription they show where usage goes, not what you pay. The report puts them next to the totals Claude Code itself records for the same sessions.

## Needs

- Node 22 or newer.

## Install

```bash
claude plugin marketplace add dvasyliev/claude-plugins
claude plugin install session-audit@dvasyliev
```

## Use

- `/session-audit:review`: the current project with its worktrees and subfolders, last 7 days.
- Name another selection in words: "last 14 days", "all projects", "from 20 to 30 November", "the session about the Django course".
- After a run: "review this run, what can be improved".
- Agent quality: "how well do my agents do", "did the change to the reviewer on 1 December help". Per subagent type: cost and minutes per run, what rework costs (the same task run again), how often work passes review the first time (from `VERDICT: PASS|FAIL` or `<item>: PASS|FAIL` lines in the agent's report), and the same numbers for an earlier period side by side.

The script also runs on its own:

```bash
node skills/review/scripts/measure.mjs --all --days 14
node skills/review/scripts/measure.mjs --prompts <session id>
node skills/review/scripts/measure.mjs --agents --since 2026-12-01 --compare 2026-11-24..2026-11-30
```

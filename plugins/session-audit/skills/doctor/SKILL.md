---
name: doctor
description: Use when the user wants the project's instructions checked - contradicting or duplicated rules, references to files, sections, skills, agents or make and npm commands that do not exist, unused skill files, steps with no way out (суперечності в інструкціях, перевір CLAUDE.md і скіли, биті посилання, дублі правил, здоров'я інструкцій).
---

# Doctor: the state of the project's instructions

First read [common rules](${CLAUDE_PLUGIN_ROOT}/references/common.md): levels, decisions log, report, cost of the review itself. Run from the project's root. No period: the instructions as they are now.

## 1. Script

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/doctor.mjs" [--root <dir>]
```

It prints broken references (and, apart, names without a folder that no file has), skill files nothing mentions, agents whose frontmatter model differs from the model a text names, what every session loads, and the instruction files in reader batches.

The script matches text, so open the source line of every finding before showing it. A name of a file that a run creates, a made-up example or another repository's file is not a finding.

## 2. Claude Code's own checks

Do not repeat what these do; run them in the background and use their result:

```bash
claude -p "/skill-doctor" --no-session-persistence
claude -p "/doctor prompt-audit" --no-session-persistence --permission-mode dontAsk --max-budget-usd 5 --output-format json
```

`/skill-doctor` (v2.1.252+): context cost and use of each skill. `/doctor prompt-audit` (v2.1.283+): stale and contradicting instructions; a path after it limits the check, its JSON carries the cost. When one is missing, fails or stops at the budget, say so under Limits and give the user the command to type.

## 3. Readers

One Sonnet subagent per reader batch of the script, all in parallel. Each reads its batch and the always-loaded files, and returns every one of these it finds, worst first:

- **Contradiction**: two rules that cannot both be followed. Two quotes, each with `file:line`.
- **Duplicate**: the same rule written in several places. Each place with `file:line` and quote.
- **No way out**: a step that does not say what to do when it fails (a check, a gate, a refused call).
- **Rule with no place**: a rule that says neither when it applies nor at which step.

Without two quotes a contradiction is not a finding. A rule and its stated exception are not a contradiction.

The main session opens every quoted line and keeps a finding only when the quotes are there and mean what the reader says. With more than one batch, say under Limits that contradictions between files of different batches were not looked for.

## 4. Merge and levels

One cause is one item, whichever of the script, the built-in checks and the readers saw it.

- **Critical**: a contradiction or broken reference in a file every session loads, or one that can end in deleting, publishing or a wasted paid step.
- **Important**: a contradiction, broken reference or model mismatch in a skill or agent file; a step with no way out.
- **Minor**: duplicates, unused files, rules with no place.

## 5. Report

The Doctor template of [report-template.md](${CLAUDE_PLUGIN_ROOT}/references/report-template.md), then the closing steps of the common rules.

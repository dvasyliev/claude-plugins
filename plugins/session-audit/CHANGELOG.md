# Changelog

## 4.2.0 (2026-12-29)

### Features

- give every flagged thing a verdict and check the report for gaps (b9d38c9)

### Fixes

- keep agent messages out of the author's and nested agents to real agent folders (8afbb20)
- raise a finding to critical only for real harm and check what was fixed since (cf8af12)
- correct what the audit scripts miss, miscount and hide (52eabdc)

## 4.1.0 (2026-12-23)

### Features

- add babysit and doctor, one plan from four audits (55b556f)

### Fixes

- resolve review findings in doctor, issues and the skills (a29ff64)
- skip npm scripts run in a sibling folder (73fe299)

## 4.0.1 (2026-12-23)

### Fixes

- correct the model prices and add the 5.6 models (2fd14b5)

## 4.0.0 (2026-12-13)

### Breaking

- pick sessions with --sessions all|this and --days, read every author message (b1f467a)

## 3.4.0 (2026-12-12)

### Features

- investigate each fix before proposing it (766d4be)

## 3.3.0 (2026-12-12)

### Features

- add decisions log and challenge findings before showing them (356326f)

## 3.2.1 (2026-12-11)

### Features

- --sources mode: cost of each source of context (7e71cfb)

## 3.2.0 (2026-12-11)

### Features

- short summary by group and level before asking which fixes to apply (e68c667)

## 3.1.0 (2026-12-11)

### Features

- add all skill running cost and issues in one report (2fe785c)

## 3.0.0 (2026-12-11)

### Breaking

- merge rework and all into issues, keep two skills (b56d3f9)

## 2.0.0 (2026-12-11)

### Breaking

- replace review with cost, issues, rework and all skills (104878e)

### Features

- review by group with three severity levels and --issues (aeb5362)

## 1.2.0 (2026-12-11)

### Features

- flag hooks that inject text many times and sample them with --hook (d78f002)

## 1.1.0 (2026-12-08)

### Features

- --agents mode with period comparison (37b7f9b)
- agent metrics per type from transcripts (86beb87)
- keep each run's report and first prompt (6ca02e0)

### Fixes

- stricter verdicts, local window dates, flag checks (506aeb4)

### Other

- agents mode in the review skill (7e2a431)

## 1.0.0 (2026-12-07)

### Features

- add the review skill: cost, cache, context, subagents, tools and signals per session, with ranked fixes and a report template

### Fixes

- count cache rewrites after compaction, check totals against Claude Code's own, include worktrees and subfolders

# Report template

Fill every section from `measure.mjs` output and your reading; drop a section only when it has nothing (say "none" in Summary instead). Numbers come from the script, never estimated. Write in the language the user speaks; keep ids, file names and commands as they are. Name sessions by their first prompt with the short id after it; when that prompt says nothing ("go", a pasted JSON), use the id and what the session did, from `--prompts` if you read it. The window is the script's `Window` line: `--days N` counts back N×24 h from now, so it spans N+1 dates.

```markdown
# Claude Code sessions: <project or "all projects">, <from> – <to>

## 1. Summary

- Cost: $<total> API-equivalent (main $<main>, subagents $<agents>), <N> sessions, <N> subagents, <N> steps.
- Biggest loss: <one line: the finding that costs most, with $>.
- Do first: <the 1–2 fixes from section 10, with expected saving>.
- Against the last report (<date>): <cost per day then and now, signals that went away or grew, which proposed fixes show in the numbers>. Drop this line when there is no earlier report.

## 2. Cost and shares

- By model: <model share, from the Cost line>.
- At context over 150k: <%> of cost. From sessions active 8h+: <%>. From sessions with 10+ subagents: <%>.
- Output in responses over 4k tokens: <%>. Peak hours: <hh–hh (%)>.

## 3. Where tokens go

| Part | ~Tokens |
|:--|--:|
| Tool results: <tool> | <as printed, k or M> |
| Tool inputs | <…> |
| Assistant text | <…> |
| Thinking | <…> |

## 4. Sessions

| Session | Entry | Day | $ main + agents | Steps | Start | Avg ctx | Compactions | Agents |
|:--|:--|:--|--:|--:|--:|--:|--:|--:|
<the rows the script prints: top 12 by cost>

## 5. Subagents

| Type | Runs | $ | On Opus | Median steps | Median start |
|:--|--:|--:|--:|--:|--:|
<the rows the script prints: top 10 types by cost>

## 6. Skills

From signal A7.

| Skill | Turns | $ while active | Output per $ |
|:--|--:|--:|--:|
<the rows A7 prints>

## 7. Cache

From the `Cache rewrites` line and B1/B3/B4.

- After pauses: <N>× $<x>. After compactions: <N>× $<x>. After model switches: <N>× $<x>. Other: <N>× $<x>.
- Compactions: <N>; sessions with the most: <session (N, min)>.

## 8. Costliest responses

| Session | $ | Context | Cache write share | Prompt | Cause |
|:--|--:|--:|--:|:--|:--|
<top 5 from `Costliest responses`, cause as the script prints it>

## 9. Findings

Group by catalogue letter (A start context, B context in a session, C main session, D subagents, E instructions → scripts, F friction, G the run). Per finding:

### <ID>. <short name>
- **Fact:** <number from the script or from reading, with session examples>.
- **Cause:** <what makes it happen here, after checking the project's instructions>.

Intentional choices (an agent kept on Opus by a project rule, Desktop for a short job): one line each under "Not a problem".

## 10. Fixes, ranked

At most 7, by saving per effort:

| # | Fix | Finding | Change (file and edit) | Saving |
|--:|:--|:--|:--|--:|
| 1 | <what> | <ID> | <`path`: what changes> | ~$<x>/week or <min> |

## 11. Limits

- Prices are API list prices, not the bill on a subscription. Claude Code's own total for the same sessions: $<from the Check line> against the script's $<…> (it also counts compaction summaries and side calls the transcripts do not show).
- <Unpriced models, if the script named any: priced as Opus 5.>
- This review cost $<from `--total`>.
- <What the script could not see: e.g. the content of claude.ai connectors, author corrections read only in <N> sessions.>
```

## Agents mode report

```markdown
# Agents: <project>, <window> [compared with <window>]

| Type | Runs | $/run | Min/run | Total $ | Rework $ (share) | First pass (tasks) | Rounds | Tool errors |
|:--|--:|--:|--:|--:|--:|--:|--:|--:|
<rows as the script prints them; with --compare, before → now>

- Task keys: <how tasks were matched, from the header>.
- Top rework: <the tasks, with runs and $, and whether they were failures or asked-for re-runs>.
- Findings: <D8/D9 with type and numbers; for a comparison, what moved and whether the change explains it>.
- Fixes: <at most 3, file and edit, expected saving>.
```


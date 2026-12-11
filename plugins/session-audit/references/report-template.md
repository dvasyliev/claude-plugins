# Report template

Fill every section from `measure.mjs` output and your reading; drop a section only when it has nothing (say "none" in Summary instead). Numbers come from the script, never estimated. Write in the language the user speaks; keep ids, file names and commands as they are. Name sessions by their first prompt with the short id after it; when that prompt says nothing ("go", a pasted JSON), use the id and what the session did, from `--prompts` if you read it. The window is the script's `Window` line: `--days N` counts back N×24 h from now, so it spans N+1 dates.

Every group ends with a "Findings and fixes" section in three levels, **Critical**, **Important** and **Minor**, with the thresholds of the group's skill. Nothing is dropped for being small: small items go to Minor. A level with no items says "none". Every table has these columns:

| # | Issue/Fix | Sessions (count) | Change (file and edit) | Saving or why |
|--:|:--|:--|:--|:--|

- `cost`: Issue/Fix = the fix, with its finding ID; Saving = ~$/week or minutes.
- `issues`: Issue/Fix = the mistake, with the quoted author message; Saving or why = the rule it broke, or why it matters (damage, wasted paid step, said N times).
- `rework`: Issue/Fix = the type and its numbers; Saving = the rework $ the fix would remove.

## Layout by group

- `cost`: the Cost template below (sections 1–10).
- `issues`: the Issues template below.
- `rework`: the Rework template below.
- `all`: one report: Summary (cost, issues and rework lines, then "Do first"), then Cost (sections 2–9, with its Findings and fixes), Issues, Rework, and one Limits at the end.

## Cost

```markdown
# Claude Code sessions: <project or "all projects">, <from> – <to>

## 1. Summary

- Cost: $<total> API-equivalent (main $<main>, subagents $<agents>), <N> sessions, <N> subagents, <N> steps.
- Biggest loss: <one line: the finding that costs most, with $>.
- Issues: <N> mistakes (<N> Critical), <N> rejections; rework: <N> types with 30%+ rework. (In `all` only.)
- Do first: <the 1–2 fixes from Critical, with expected saving>.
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

## 9. Findings and fixes

Per finding, grouped by catalogue letter (A start context, B context in a session, C main session, D subagents, E instructions → scripts, F friction, G the run):

### <ID>. <short name>
- **Fact:** <number from the script or from reading, with session examples>.
- **Cause:** <what makes it happen here, after checking the project's instructions>.

Intentional choices (an agent kept on Opus by a project rule, Desktop for a short job): one line each under "Not a problem".

Then the fixes, by saving per week (thresholds in the `cost` skill):

### Critical

| # | Fix | Sessions (count) | Change (file and edit) | Saving |
|--:|:--|:--|:--|--:|
| 1 | <what> (<ID>) | <ids> (<N>) | <`path`: what changes> | ~$<x>/week or <min> |

### Important

<same table>

### Minor

<same table; a fix worth less than it costs to keep goes here, with that said>

## 10. Limits

- Prices are API list prices, not the bill on a subscription. Claude Code's own total for the same sessions: $<from the Check line> against the script's $<…> (it also counts compaction summaries and side calls the transcripts do not show).
- <Unpriced models, if the script named any: priced as Opus 5.>
- This review cost $<from `--total`>.
- <What the script could not see: e.g. the content of claude.ai connectors, author corrections read only in <N> sessions.>
```

## Issues

```markdown
# Issues: <project or "all projects">, <from> – <to>

## Summary

- Read: <N> sessions with author messages, <N> author messages, <N> rejections, <N> repeated errors (the `Total:` line), in <N> batches.
- Mistakes: <N> Critical, <N> Important, <N> Minor; <N> of them break a rule that already exists.
- Do first: <the 1–2 Critical fixes>.

## Findings and fixes

For every item: the catalogue ID (I1–I6), the quoted author message (or the rejection or the error), the session ids with the count, what the agent did wrong, and the rule it broke if one exists.

### Critical

| # | Issue | Sessions (count) | Change (file and edit) | Why |
|--:|:--|:--|:--|:--|
| 1 | <I2: "<quoted message>"> <what the agent did wrong> | <ids> (<N>) | <`path`: the sentence to add at the step where it applies, or the check or hook> | <said N times / broke `<rule file>` / broke, deleted or published / wasted a paid step> |

### Important

<same table; Change filled when a fix is clear>

### Minor

<same table: answer format, language, style, wording>
```

## Rework

```markdown
# Rework: <project>, <window> [compared with <window>]

| Type | Runs | $/run | Min/run | Total $ | Rework $ (share) | First pass (tasks) | Rounds | Tool errors |
|:--|--:|--:|--:|--:|--:|--:|--:|--:|
<rows as the script prints them, worst rework first; with --compare, before → now>

- Task keys: <how tasks were matched, from the header>.
- Top rework: <the tasks, with runs and $, and whether they were failures or asked-for re-runs>.

## Findings and fixes

D8/D9 per type, with numbers; for a comparison, what moved and whether the change explains it. Types worst first, in the three levels:

### Critical

| # | Fix | Sessions (count) | Change (file and edit) | Saving |
|--:|:--|:--|:--|--:|
| 1 | <type: rework share, first pass> | <ids> (<N>) | <`path`: the rule the writer lacks, or the reviewer's rule to fix> | ~$<x> rework |

### Important

<same table>

### Minor

<same table>
```


# Report template

Fill every section from `measure.mjs` output and your reading; drop a section only when it has nothing (say "none" in Summary instead). Numbers come from the script, never estimated. Write in the language the user speaks; keep ids, file names and commands as they are. Name sessions by their first prompt with the short id after it; when that prompt says nothing ("go", a pasted JSON), use the id and what the session did, from `--prompts` if you read it. The window is the script's `Window` line: `--days N` counts back N×24 h from now, so it spans N+1 dates.

Every report splits its findings into three levels, **Critical**, **Important** and **Minor**, with the thresholds of the skill. Nothing is dropped for being small: small items go to Minor. A level with no items says "none". `babysit`, `doctor` and `all` take their columns from their own templates below. A `cost` or `issues` report ends with a "Findings and fixes" section, and every table there has these columns:

| # | Issue/Fix | Sessions (count) | Change (file and edit) | Saving or why |
|--:|:--|:--|:--|:--|

- `cost`: Issue/Fix = the fix, with its finding ID; Saving = ~$/week or minutes.
- `issues`: Issue/Fix = the mistake, with the quoted author message (for rework: the type and its numbers); Saving or why = the rule it broke, or why it matters (damage, wasted paid step, said N times, the rework $ the fix would remove).

After the three levels, add **Already covered**: one short line per finding that a rule, check or later fix already covers and that did not recur after its date (name the rule or commit). A finding the decisions log marks as fixed, but that happened again, goes in its level as "the fix did not work: <entry id>".

A `cost`, `issues` or `all` report has this section right before Limits: the coverage table with every row judged ("Coverage" in the common rules). The keys and the verdict words stay as the script wrote them. Number the items through the whole report, so `finding 4` means one item.

```markdown
## Coverage

| Key | Fact | Verdict | Why |
|:--|:--|:--|:--|
| signal D1 | general-purpose agents: 1 | finding 4 |  |
| signal A4 | tool schemas loaded in full and never called: 1 | no problem | <the rule or fact that shows it> |
```

## Layout

- `cost`: the Cost template below (sections 1–10).
- `issues`: the Issues template below.
- `babysit`, `doctor`: their templates below.
- `all`: the All template below. The numbers of the parts stay as evidence under it, short.

## Cost

```markdown
# Claude Code sessions: <project or "all projects">, <from> – <to>

## 1. Summary

- Cost: $<total> API-equivalent (main $<main>, subagents $<agents>), <N> sessions, <N> subagents, <N> steps.
- Biggest loss: <one line: the finding that costs most, with $>.
- Do first: <1–2 fixes, with expected saving>.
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
- **Cause:** <what makes it happen here, after checking the project's instructions; or "Supposed: <cause>; to prove it: <what to check>">.
- **Since then:** <fixes made after the evidence, or "none found">.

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
- Rework: <N> subagent types with 30%+ rework or first pass under 60% (the table below).
- Your own decisions, not counted as mistakes: <N> messages choosing what runs next or asking for prompts for other sessions.
- Do first: <1–2 fixes>.
- Against the earlier period (only on a before/after request): <rework share and first pass of each affected type, and mistakes per level, before → now>.

## Rework (evidence)

Rows as `--agents` prints them, worst rework first; with `--compare`, before → now. Task keys: <how tasks were matched, from the header>.

| Type | Runs | $/run | Total $ | Rework $ (share) | First pass (tasks) | Rounds |
|:--|--:|--:|--:|--:|--:|--:|

## Findings and fixes

One list for both kinds of mistake. For an author-caught item: the catalogue ID (I1–I6), the quoted author message (or the rejection or the error), the session ids with the count, what the agent did wrong, the rule it broke if one exists, and any fix made since. For a rework item: D8/D9, the type with its numbers, and the reason from a FAIL report.

### Critical

| # | Issue | Sessions (count) | Change (file and edit) | Why |
|--:|:--|:--|:--|:--|
| 1 | <I2: "<quoted message>"> <what the agent did wrong> | <ids> (<N>) | <`path`: the sentence to add at the step where it applies, or the check or hook> | <said N times / broke `<rule file>` and what it cost / broke, deleted or published / wasted a paid step> |

### Important

<same table; Change filled when a fix is clear>

### Minor

<same table: answer format, language, style, wording>
```

## Babysit

```markdown
# Babysit: <project>, <from> – <to>

## Summary

- Read: <N> sessions, <N> author messages (the `Total:` line), in <N> batches.
- Manual work: <N> Critical, <N> Important, <N> Minor.
- Your own decisions, not counted as manual work: <N> messages choosing what runs next or asking for prompts for other sessions.
- Do first: <1–2 fixes>.

## Findings and fixes

### Critical

| # | What the author did by hand | Times (sessions) | Cause | Fix (file and edit) |
|--:|:--|:--|:--|:--|
| 1 | <J2: "<quoted message or question -> answer>"> | <N> (<ids>) | <missing rule / rule did not fire / needless question / missing script> | <one fix> |

### Important

<same table>

### Minor

<same table>
```

## Doctor

```markdown
# Doctor: <project>, <date>

## Summary

- Instructions: <N> files, ~<N> tokens, ~<N> loaded in every session (the script).
- Findings: <N> Critical, <N> Important, <N> Minor.
- Do first: <1–2 fixes>.

## Findings and fixes

### Critical

| # | Finding | Where (`file:line`, both quotes for a contradiction) | Fix | Why |
|--:|:--|:--|:--|:--|

### Important

<same table>

### Minor

<same table>

## Limits

- <built-in checks that did not run, with the command to type>; this review cost $<from `--total`>.
```

## All

```markdown
# Improvement plan: <project>, <from> – <to>

## Summary

- Cost: $<total>, <N> sessions. Messages read: <N>. Instructions: <N> files.
- Found: <N> Critical, <N> Important, <N> Minor.
- Your own decisions, not counted as mistakes or manual work: <N> messages choosing what runs next or asking for prompts for other sessions.
- Do first: <1–2 fixes>.

## Plan

### Critical

| # | Problem (parts that saw it) | Evidence (sessions, count, `file:line`) | Fix | File | Expected benefit |
|--:|:--|:--|:--|:--|:--|

### Important

<same table>

### Minor

<same table>

## Order

<the item numbers in the order to carry them out, with why that order>

## Evidence

<from `cost`: cost and shares, costliest sessions; from `issues`: the rework table. Short.>

## Limits

<what was not read or not run; this review cost $<from `--total`>>
```


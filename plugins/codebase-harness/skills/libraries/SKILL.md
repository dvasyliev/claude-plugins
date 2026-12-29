---
name: libraries
description: Use when the user wants to choose or change which library each job uses in this project, or wants the libraries rule that was skipped when the harness was set up.
---

# Choose the libraries

Sets the `libraries` answers of a project that already has the harness, and adds the `libraries` module if it is missing. The template is the one the `setup` skill (`../setup/SKILL.md`, next to this skill's folder) describes. Ask as `../../references/questions.md` (from this skill's base directory) says.

1. Stop if `.claude/harness.json` is missing: the project has no harness yet; offer `/codebase-harness:setup`.
2. Run `git status --short`. If a file this skill writes is uncommitted (`.claude/harness.json`, `.claude/settings.json`, `skills-lock.json`, or anything under `.claude/rules/harness/` or `.claude/skills/`), stop and tell the user, as setup's step 1 says. Other uncommitted files are another agent's work: leave them, and commit only this skill's files in step 7.
3. Stop if the `version` in `.claude/harness.json` is older than the template's: running it here would also update every module. Offer `/codebase-harness:update` first.
4. Follow setup's **Libraries** step for every section of the project's `stacks` (with a folder app in `stackFolders`, also the React sections, whose answers go to `.claude/rules/harness/nextjs/libraries.md`) (and installed modules, for a section with `modules`), not only those with no answer: a current answer is the recommended library, and the user can change any of them.
5. Run setup's step 3 with only the answers that change: `libraries`, and `modules` with `libraries` added when it is not listed.
6. Follow setup's merge steps for the `harness:` lines it printed. A `.claude/rules/harness/libraries.md` the project wrote by hand comes up as a file the project already had.
7. Run the full check (`bash .claude/hooks/check-all.sh --force`), then commit only the files this run changed: `.claude/harness.json`, the rules under `.claude/rules/harness/` and, when an answer added or removed a skill, `.claude/skills/<skill>/`, `skills-lock.json` and `.claude/settings.json`. Take the ones `git status --short` shows (`git add <paths>`, then `git commit -- <paths>`, so another agent's staged files stay out), with the message `chore(harness): set the libraries`.
8. Tell the user what changed, section by section.

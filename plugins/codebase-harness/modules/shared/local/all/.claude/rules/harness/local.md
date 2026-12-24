<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Local mode

This project is not the user's own, and the harness here is only on this computer. This rule wins over the other harness rules, skills and plugins where they say otherwise.

## The project decides the style

- Before the first change, read its `CONTRIBUTING.md`, its pull request template and its CI workflows, and follow them. For the rest (names, structure, errors, comments, tests) do as the code around the change does, also where a harness rule or a best-practices skill says it differently.
- Change only what the feature needs. No fixes, refactoring, formatting, renames or updates elsewhere; tell the user about a real bug you come across instead.
- Do not propose new tools, checks, folders, dependencies or docs for the project.
- Test with the project's own test framework, and run the app as its docs say, never against the user's real data or accounts.

## Nothing of the harness goes into git

- Never commit or `git add -f` anything git ignores here: `.claude/`, `CLAUDE.local.md`, and the specs and plans in `docs/superpowers/`, also where a skill says to commit them.
- No mention of the harness, its skills, or a spec or plan in code, commits, branch names or pull requests.
- No Claude attribution or session link in a commit or a pull request: no `Co-Authored-By`, no "Generated with", also when other instructions ask for one.
- A harness fix (`self-improve`) goes into the plugin or into the files in `.claude/`, never into a tracked file.

## Branches

- `main` (the default branch) stays equal to the official repository's: never commit to it.
- One branch per feature; starting a feature counts as the user's request for one. Create it from the official repository's latest code, where `upstream` is its remote (`origin` when there is no `upstream`): `git fetch upstream`, then `git switch -c <name> --no-track upstream/main`. Work in this checkout; offer no worktree.
- With uncommitted changes in the way, ask the user first.
- Do not merge a finished feature branch into `main`.

## Bringing a feature to the official repository

Only when the user asks; never push or open a pull request or an issue before that.

1. Check what the project wants first (an issue, a discussion, an approval) and tell the user what is missing.
2. Bring the branch up to date with `upstream/main` and run the project's own checks.
3. Read the whole diff (`git diff upstream/main...HEAD`): only the feature, nothing of the harness, no personal data.
4. Show the user the pull request's title and text, written as the project's template asks, and open it after they agree.

---
name: env-rename
description: Use when renaming environment variables, one or all of them (to provider prefixes, say) - changes the code, the env files without reading their values, the docs and the host, in an order that never breaks the running site.
---

# Renaming environment variables

Never read or print a secret env file or a value; every step below works with names only.

## 1. The list

1. List the variables: `.env.example`, and what the code reads (`bash .claude/checks/env-sync.sh` names any it lacks).
2. Propose new names by `.claude/rules/env.md`. Keep a name a library or the host reads by itself, unless the library also reads the new one (check its docs).
3. Find variables nothing reads any more: search each name in the code, configs and the libraries that read the environment themselves. Propose removing them too.
4. Show the user one table, group by group: old name, new name (or "remove"), what it is for. Wait for their answer; change only the names they approve.

## 2. The project

1. Rename in the code, scripts, configs, tests and the current docs (not old specs and plans): search each old name as a whole word and replace it.
2. Rename in every env file: `bash .claude/scripts/env-rename.sh OLD_NAME=NEW_NAME [...]`. It prints only names.
   Remove a variable from every env file with `bash .claude/scripts/env-remove.sh NAME [...]`.
3. Write `.env.example` in the new groups and order, then `bash .claude/scripts/env-align.sh` puts the local file in the same order.
4. Run `bash .claude/checks/env-sync.sh` and the `check` script, then the tests that read the renamed variables. Commit.

## 3. The host

Only when the project deploys somewhere that keeps its own variables (a hosting dashboard or CLI), and only after the user agrees, since this changes the live site:

1. Add each new name on the host with the old one's value, never shown: send it from the local file when that holds the host's values (`bash .claude/scripts/env-to-host.sh OLD_NAME -- <host CLI add NEW_NAME>`), else ask the user to copy it in the dashboard. List the host's variables to check the new names are there.
2. Ask before pushing; deploy and check that the site works (sign-in, a page that reads the database).
3. Then remove the old names from the host, with the user's approval. A name an integration of the host sets by itself stays there, unused.

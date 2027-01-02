# Changelog

## 3.42.0 (2027-01-01)

### Features

- pin today in end-to-end tests and keep that build apart (5fe18d3)

## 3.41.0 (2026-12-31)

### Features

- make features reuse what the project already has (0e2b319)

## 3.40.0 (2026-12-31)

### Features

- plan what a feature keeps after an action and what clears each wait (36ea495)

## 3.39.1 (2026-12-30)

### Fixes

- stop knip failing on jscpd in node projects (151be76)

## 3.39.0 (2026-12-30)

### Features

- offer end-to-end tests on CI weekly instead of on every push (9515ee4)

## 3.38.0 (2026-12-30)

### Features

- look for what a feature's new routes do besides their result (27917ec)

## 3.37.0 (2026-12-30)

### Features

- stop a commit by Claude that brings copied code (9bf1e99)

## 3.36.0 (2026-12-30)

### Features

- review a feature's whole diff before the security review (0792276)

## 3.35.0 (2026-12-29)

### Features

- run the full pytest suite in 4 processes and agents' runs through testmon (a671e49)

## 3.34.2 (2026-12-29)

### Fixes

- correct rules and skills that contradict or lose data (a10fef3)

### Other

- bring the readme and module docs up to date (663907c)

## 3.34.1 (2026-12-29)

### Fixes

- keep the project's own mcp servers and moved agents on update (b44c640)

## 3.34.0 (2026-12-29)

### Features

- lint skills with markdownlint and review each new one (b0d00bb)

## 3.33.0 (2026-12-29)

### Features

- keep skills and agents clearly structured (c86a72a)

## 3.32.0 (2026-12-28)

### Features

- give Rust, Swift and Android structure rules and audits (c79b27e)
- make the shared rules fit every stack (fee356b)

## 3.31.0 (2026-12-28)

### Features

- run Swift and Android in CI and guard signing keys (7410fd8)

## 3.30.0 (2026-12-28)

### Features

- add the Android stack (3e57b53)

## 3.29.0 (2026-12-28)

### Features

- add the Swift stack (e69de24)

## 3.28.0 (2026-12-27)

### Features

- start next-devtools only in a next-debugger agent (1f74cd9)

## 3.27.1 (2026-12-25)

### Fixes

- make a second end-to-end run wait for the first (36f84b9)

## 3.27.0 (2026-12-25)

### Features

- write a deeper spec for a big feature (d6206e6)

### Fixes

- point a worktree's first session at the plugins it started without (e175e0d)

## 3.26.1 (2026-12-24)

### Fixes

- find screenshots and the main checkout in a clone with git data of its own (43f4c90)

## 3.26.0 (2026-12-24)

### Features

- give worktrees a harness that git hides (f5bcbcd)

## 3.25.0 (2026-12-24)

### Features

- require screenshots of UI changes before main (d602ebc)

## 3.24.0 (2026-12-23)

### Features

- limit the cores that checks and cargo builds take (e9428b7)

## 3.23.0 (2026-12-23)

### Features

- add the rust stack, shell practices and local mode (c0ac353)

## 3.22.0 (2026-12-23)

### Features

- stop runaway check runs and fill new worktrees (4b15ecf)

## 3.21.1 (2026-12-23)

### Fixes

- close gaps the security scan found (75fdc31)
- run the pre-commit tests without the hook's GIT_DIR (9e27f57)

## 3.21.0 (2026-12-22)

### Features

- turn the claude security plugin on only for a scan (afd08aa)
- run pytest at turn end only when Python changed (4594310)

## 3.20.0 (2026-12-21)

### Features

- lighter local end-to-end runs (37e1ede)

## 3.19.0 (2026-12-20)

### Features

- audit dev tools at critical and accept known skill audit failures (963ce70)

## 3.18.0 (2026-12-18)

### Features

- review every task that changes a reviewer, gate or check script (e80ba16)

## 3.17.0 (2026-12-18)

### Features

- feature skill runs the design skill for UI changes (bf0910a)

### Fixes

- start the next plan session in the background instead of asking for /clear (446ca4f)

### Other

- release v3.16.2 (9f64ae8)

## 3.16.2 (2026-12-14)

### Fixes

- start the next plan session in the background instead of asking for /clear (9f01d19)

## 3.16.1 (2026-12-13)

### Fixes

- keep knip and ESLint off the CI workflow's playwright and the git hooks (6aeab43)

## 3.16.0 (2026-12-12)

### Features

- add headers, cookies, CSRF and uploads to the Next.js security rule (bfae891)
- block discarding the whole tree and invisible characters (1b765ec)
- check spacing changes by measuring every element (f6c5b93)

## 3.15.0 (2026-12-11)

### Features

- env-sync skips $NAME variables and the system's own (e53fe28)

## 3.14.1 (2026-12-11)

### Fixes

- check that new CSS loaded and say how to push after a release (27bb064)

## 3.14.0 (2026-12-11)

### Features

- stop the editor watching hidden folders and Claude worktrees (fd791e7)

## 3.13.0 (2026-12-11)

### Features

- env-sync reads only srcDirs and skips .harness-env-sync-ignore (5862f2b)

### Fixes

- ask which optional skills to remove on update (8a9a349)

## 3.12.0 (2026-12-11)

### Features

- install only the skills and rules a project uses (38f0b4a)

## 3.11.0 (2026-12-11)

### Features

- install only the skills and rules a project uses (e62547b)

## 3.10.0 (2026-12-11)

### Features

- run stop-hook checks in parallel, check only changed files (138710e)

## 3.9.2 (2026-12-10)

### Fixes

- give implementers the plan's constraints and review focus (3913078)

## 3.9.1 (2026-12-09)

### Fixes

- security review of the feature's own diff, browser check from a folder app (67952c4)
- folder app git hooks and prettier plugins (0a78e24)
- run the libraries skill beside other uncommitted files (68faadf)

## 3.9.0 (2026-12-08)

### Features

- set up a Next.js app in a folder beside root stacks (8ff768e)

## 3.8.0 (2026-12-08)

### Features

- sqlite module for Node, Next.js and Python (ed20fde)

### Fixes

- commit with explicit paths so another agent's staged files stay out (7bd0bbc)

### Other

- pass skills.sh audits in apply runs (383d0e7)

## 3.7.0 (2026-12-07)

### Features

- audit reads a dirty tree, judges long functions, mocks outside services (24a963e)

## 3.6.0 (2026-12-07)

### Features

- add /codebase-harness:security-audit (63e6a62)
- end each feature with a security review of its changes (caee6bb)
- install other authors' skills only when their skills.sh audits pass (7137c86)
- give Claude a security rule for each web stack (1e2b500)
- check the desktop window's protection in a test (811e890)
- flag eval, unsafe HTML and javascript: links in the linters (d8336e3)
- add a security module that audits workflows and packages (8cd3164)
- turn on all of ruff's security rules (5bfaec6)
- wait a day before installing a new package version (04ac1c1)
- review two or three adjacent tasks on the same files together (6124638)

### Fixes

- pin CI actions to commits and stop sending every secret (5c0aff0)
- build review packages from the task's own commits when others commit to main (f40452c)

## 3.5.3 (2026-12-05)

### Fixes

- pass only E2E_ secrets to the end-to-end tests on CI (34f4c5e)

## 3.5.2 (2026-12-05)

### Fixes

- skip the install in git hooks when the lockfile is missing (72b018e)

## 3.5.1 (2026-12-05)

### Fixes

- say how end-to-end tests on CI get the services they need (d13db68)

## 3.5.0 (2026-12-04)

### Features

- run only changed end-to-end tests before a push when CI runs them all (8c77051)

### Fixes

- regenerate route types after adding a Next.js route (0c4c46d)

## 3.4.3 (2026-12-04)

### Fixes

- keep uv extras in git hooks and treat VITEST as builtin (a617168)

## 3.4.2 (2026-12-04)

### Fixes

- nest next.js and test configs and hide their build folders (110fcdb)

## 3.4.1 (2026-12-04)

### Fixes

- nest config files by exact name, not glob (47b0171)

## 3.4.0 (2026-12-04)

### Features

- add the editor module for VS Code file nesting and hidden caches (d9e17da)

## 3.3.0 (2026-12-04)

### Features

- write every harness rule into .claude/rules/harness/ (cc7e6e0)
- run the Claude Code hooks from the plugin (0525a36)
- add a rule to fetch the Claude Code docs for skills and subagents (eab538b)

### Fixes

- wait for busy end-to-end ports before the pre-push tests (be5240c)

## 3.2.0 (2026-12-03)

### Features

- rules for running plans faster (7575da3)
- run all unit tests before a push (0f6c722)
- run only the affected unit tests on the Stop hook (3598562)
- block the Stop hook once per set of failing checks (6627966)

### Fixes

- fill the libraries defaults before the skills that need them (c2fc84c)
- leave the harness's git hooks out of Prettier on Node (fe514a1)

## 3.1.0 (2026-12-03)

### Features

- plans run without stops between them (d4c6928)

### Other

- load the structure and React skills rules only for code files (0814bee)

## 3.0.3 (2026-12-03)

### Fixes

- keep a JSON file's formatting when the merge changes nothing (04bc54c)

## 3.0.2 (2026-12-03)

### Fixes

- merge JSON and ignore files without conflicts on update (ab8797a)

## 3.0.1 (2026-12-03)

### Fixes

- offer to remove a separate Context7 server instead of skipping the plugin (546d05b)

## 3.0.0 (2026-12-03)

### Breaking

- ship feature-workflow and improve-harness in the plugin (b4b09be)

### Features

- add Context7 and Superpowers as user plugins (5a8663e)
- install other authors' skills once per machine on request (a886c1a)
- add a skills rule per stack and drop stacks from feature-workflow (2389f39)
- keep one feature per session in feature-workflow (76788f9)

### Fixes

- turn chosen skills on in the project in both scopes (8878371)

### Other

- rename the plugin's skills to feature and self-improve (1edcc70)
- list skills as catalog entries instead of install commands (efd7377)

## 2.6.0 (2026-12-02)

### Features

- recommend shadcn/ui and a store for streamed state (8ce07a0)

## 2.5.0 (2026-12-02)

### Features

- design skills for React, Next.js and the Electron window (8c2b79b)

### Fixes

- the React library sections apply to the electron window too (231c35c)

## 2.4.0 (2026-12-02)

### Features

- add the electron stack, its modules, rules and docs (f2cdb1c)
- file checks can be limited to paths (a150336)
- route an add-on stack's scripts, checks and packages to its workspace (f5f7454)
- add-on stacks bring only their own files and fields (e6c8f2d)

### Other

- split apply.mjs into parts (3b2bf77)

## 2.3.1 (2026-12-01)

### Other

- add the promo video source (1707762)
- shorten the codebase-harness README (2faada7)

## 2.3.0 (2026-12-01)

### Features

- faster unit and end-to-end tests (a57935f)

## 2.2.0 (2026-12-01)

### Features

- add an i18n module for next-intl and i18next (c346c11)
- support Next.js code at the root or in src/ (e213d04)

### Fixes

- let commit hooks skip files the linters ignore (f1b0851)

## 2.1.0 (2026-11-29)

### Features

- clean up a worktree once its pull request is merged (017dd02)

## 2.0.0 (2026-11-29)

### Breaking

- env-sync is a names check and a short rule (383b0c2)

### Fixes

- guard skips prose and closes force push and hook skipping gaps (4db416b)
- the release hook stops a push the remote would reject, CI pins setup-uv (a8c97b0)

## 1.5.0 (2026-11-29)

### Features

- env-sync module keeps .env.example in step with the env file and the code (d9c1fa2)
- hooks run on the Node version the project asks for (28685d5)

## 1.4.1 (2026-11-27)

### Other

- plain technology badges with icons, drop the creator badge (4c072f4)

## 1.4.0 (2026-11-27)

### Features

- setup and update offer an audit of existing code (0549f3f)
- rules against swallowed errors and hidden retries, child process limits (cf83cc1)
- name a Node mismatch at session start and in setup; CI uses its Node (bd7f029)
- dependency-cruiser module checks unit boundaries on Node (d874da6)
- python structure rule with src layout and default import contracts (ddf2674)
- structure rule for node with flat role-named files and a public entry (9970ee5)
- structure rule from the research, with growth steps and a composition root (3eb5b43)
- structure rule shared by every stack, with a part per stack (88ec7c6)

### Fixes

- close final review gaps in update, setup, structure rules and pytest (cf34ffc)
- update finds new audit areas from base, not an old catalog (817a06e)
- dependency-cruiser setup records the baseline after the constants (abf38f5)
- import-linter setup says when default contracts apply and the ignore order (ff1d1b3)
- structure rule places shared code and types by stack (888f493)

### Other

- describe structure rules, Node check and swallowed-error rules (995dce4)
- keep bare lines where the module does not bring the skill (b4d9edf)
- rules keep only what the installed skills do not say (c5a6b69)

## 1.3.0 (2026-11-26)

### Features

- open-source skill (6033943)
- releases module (ad20afa)
- release script for the releases module (b444c4c)
- pre-push runs one step per module from .githooks/pre-push.d (d9cf745)
- modules may share a file with the same text (432113d)
- ci and dependency-updates modules for GitHub (e86b22c)

### Fixes

- open-source skill hands the force push to the user (412fc0a)
- open-source skill covers remote-only branches and hooks in the clone (617b30b)
- playwright pre-push step skips the suite for a release commit on green code (caf6184)
- release script stops on odd versions and existing tags, reads CRLF pyproject (8529bb4)
- open-source skill gates every history step and runs in the right order (199c584)
- implementer subagents run dupes and knip before committing (ccb9ce0)
- release hook matches HEAD pushes, skips behind remotes, sets push.followTags (19247da)
- release script stops on dirty files and reports failed steps (a540e46)

### Other

- stacks in the banner in their own colours with logos (31c6355)
- labelled badges, left-aligned (e38da04)
- banner and badges in the README (8b9c5c3)
- setup merges the pre-push dispatcher and checks two versions (08a7a93)
- open-source skill and releases module (2eed66f)
- pre-push migration and skip tests (c3e81e4)

## 1.2.0 (2026-11-25)

### Features

- feature-workflow offers a worktree when the work calls for one (3e739e2)

### Other

- move Contributing and License above the courses (0165e36)

## 1.1.1 (2026-11-25)

### Fixes

- guard every secret env file, keep the example open (3ce8854)

### Other

- one guard.sh hook instead of two (d529696)
- hooks rule says to edit files naming a secret env file with Edit (4a3070c)

## 1.1.0 (2026-11-25)

### Features

- one module per tool, grouped by stack (9a618ec)

### Fixes

- file-size is required on python (543b06f)

### Other

- clearer setup question folding; update skips renamed modules (1e9ed47)
- setup asks by stack; docs list modules by stack (6feac50)
- renamed names resolve to modules; migration keeps the python checks (691bfe4)

## 1.0.1 (2026-11-25)

### Other

- highlight the migration from frontend-harness (6d19b53)

## 1.0.0 (2026-11-25)

### Features

- frontend-harness is now codebase-harness, in the dvasyliev marketplace
- the python and node stacks, and several stacks in one project
- dupes checks only JavaScript, TypeScript and Python files

## 0.45.0 (2026-11-23)

### Features

- work with npm or pnpm, whichever the project uses (54b6471)

## 0.44.1 (2026-11-16)

### Fixes

- trim the serverless caching rules (73bdbf1)

## 0.44.0 (2026-11-16)

### Features

- find e2e elements by their whole name (f239392)
- add Next.js rules for e2e locators, server actions and a stale dev server (5ce11fa)
- add serverless caching, outside-code setup and request concurrency rules (11ce5b6)

## 0.43.2 (2026-11-11)

### Fixes

- find the plugin scope to update by where it is installed (22431b8)

## 0.43.1 (2026-11-11)

### Fixes

- install superpowers at user scope (874dafa)

## 0.43.0 (2026-11-10)

### Features

- add the resilience module for calls to outside services (a27371f)
- lint accessibility with the strict jsx-a11y rules (b7f5ca6)

## 0.42.0 (2026-11-07)

### Features

- skip the end-to-end tests on a push of code that already passed (17d4ffd)

## 0.41.0 (2026-11-07)

### Features

- read the end-to-end log for errors after every run (36096ae)
- keep CLAUDE.md and the rules under 200 lines (c25d57f)

### Fixes

- stop the guard hook taking a plain commit for a force push (fa824b1)

## 0.40.0 (2026-11-05)

### Features

- add the context-size module, a warning past 200K session tokens (e6a55e9)
- add the e2e output folders to the project's .gitignore (040f706)

## 0.39.0 (2026-11-04)

### Features

- keep the Mac awake in pre-push and run a project's pre-push.local (89e8fb3)

### Fixes

- start the e2e dev server on the PORT the tests use (dcde9da)
- run audit subagents on a named mid-tier model (8fe76d4)
- regenerate Next.js route types before the type check (cc6e3c6)

## 0.38.4 (2026-11-04)

### Other

- keep one README, the repository's (d66dc42)

## 0.38.3 (2026-11-04)

### Fixes

- skip embeds from other sites in the e2e accessibility check (18d42c1)

## 0.38.2 (2026-11-04)

### Fixes

- keep expectAccessible from failing knip before a spec uses it (77d69cf)

## 0.38.1 (2026-11-04)

### Other

- describe both ways to update the plugin (39ef43f)

## 0.38.0 (2026-11-04)

### Features

- fetch the newest plugin before updating a project (4d5aa1a)

## 0.37.3 (2026-11-04)

### Fixes

- fix harness files in the template first during an audit (3816956)

## 0.37.2 (2026-11-03)

### Fixes

- skip popup focus guards in the e2e accessibility check (aa5a933)

## 0.37.1 (2026-11-03)

### Fixes

- keep only hooks and inline API calls with their components (1a78d66)

## 0.37.0 (2026-11-03)

### Features

- check open menus and dialogs with expectAccessible in e2e tests (375791a)

### Fixes

- load the unit test rule only for unit tests (e1a2640)
- forbid ../ imports in Next.js e2e tests too (666449e)

## 0.36.1 (2026-11-03)

### Fixes

- ask about each module on its own in the audit (2fb1033)

## 0.36.0 (2026-11-03)

### Features

- add audit skill for code written before the harness (fdf8dcf)

### Fixes

- run playwright-cli from the project, never globally (26588f5)

## 0.35.1 (2026-11-03)

### Fixes

- give every agent a browser of its own (13e56bc)

## 0.35.0 (2026-11-03)

### Features

- turn on typed links in Next.js projects (106f1f1)

## 0.34.2 (2026-11-03)

### Fixes

- point the changelog at the commits in this repo (b5656fc)

## 0.34.1 (2026-11-03)

### Other

- match the plugin description to the README (2ef74fa)

## 0.34.0 (2026-11-03)

### Features

- let Next.js projects use server-only (4179ccd)

### Other

- install from the public frontend-harness marketplace (3c74012)

## 0.33.0 (2026-11-03)

### Features

- require the root error and not-found pages (c5c9a35)
- use private folders in routes and cover route groups (31d0e61)
- name the Next.js docs sections in the structure rule (86467aa)
- point the Next.js structure rule at the bundled docs (7d53dac)
- check every page with axe in the e2e fixture (7626cb6)

### Fixes

- treat each folder in a route group as a route (8957aa2)
- cover saves, a sleeping Mac and improve-harness (4046e7d)
- let a write show at once in the data-loading rule (dd2e17b)

## 0.32.0 (2026-11-02)

### Features

- settle libraries in one question, add a libraries skill (8b2e75e)
- ask which library each job uses (4da65b8)

### Fixes

- shorten the libraries question (c2ab725)
- recommend Base UI toasts when components use it (b2c593a)

## 0.31.0 (2026-10-29)

### Features

- wait for React before each end-to-end click, keep failure traces (b9a381e)

## 0.30.0 (2026-10-29)

### Features

- give each project its own dev server port (ec0b8a9)

## 0.29.3 (2026-10-29)

### Fixes

- keep a file waiting to be merged on a second run (0ed2d2c)
- keep knip out of .claude (d699305)

## 0.29.2 (2026-10-29)

### Other

- releases happen on push (ffad77a)
- tag releases as frontend-harness-vX.Y.Z (d02d27c)


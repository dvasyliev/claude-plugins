---
name: setup
description: Use when the user wants to set up the codebase harness (Claude Code hooks, rules, skills, checks, git hooks) in a React (Vite), Next.js, Node, Electron, Python, Rust, Swift (iOS) or Android (Kotlin) project, or one that mixes them, in their own project or only on this computer (a fork of someone else's repository), add, remove or change its stacks, modules or checks, or move a harness fix into the plugin.
---

# Set up the harness

This skill picks the modules that fit the project, runs `tasks/apply.mjs` to write them, and finishes what the script cannot: merge conflicts, `CLAUDE.md`, MCP sign-in, and a green `check` script.

**Template:** `$HARNESS_TEMPLATE` if set (a local checkout of this plugin, to try changes), else this plugin's folder: two folders up from this skill's base directory. Its version is `version` in `.claude-plugin/plugin.json`.

**Questions:** ask as `../../references/questions.md` (from this skill's base directory) says.

**Catalog:** `<template>/modules.json` lists every stack and module: what a module brings (`scripts`, `checks`, `settings` for `.claude/settings.json`, `install` commands, npm packages) and how to suggest it (`detect`, `recommended`). Each module is in a `group` (`groups`: the stacks its modules apply to), and its files are in `<template>/modules/<group>/<module>/`: `all/` for every stack it applies to, then `<language>/` and `<stack>/` for those only, laid out as in the project. Read them; do not guess.

## 1. Look at the project

First check that `jq` is installed (`jq --version`). Without it, stop and tell the user to install it (`brew install jq`, or https://jqlang.org/download/): every Claude Code hook of the harness reads its input with `jq` and does nothing, without a word, when it is missing.

1. Run `git status --short`. If anything is uncommitted, stop and tell the user: the harness merges into the project's files, and the changes may be another agent's.
2. If `.claude/harness.json` exists, this is an **update**: read its `version`, `stacks`, `srcDirs`, `modules`, `skipChecks` and `docsLanguage`. Otherwise it is an **install**. A project installed with Copier also has `.copier-answers.yml`: take `docs_language` from it, and delete it in step 4's commit. A project from before 0.19 may list `next-rules`: replace it with `page-speed`. A project from before 0.24 with `best-practices` had the performance rules in it: add `page-speed` too. A project with `performance` (0.24): replace it with `page-speed`. A project from before 0.25 with `quality`: replace it with `unused` and `dupes`, which `apply.mjs` then renames as below. A project from before 0.28 has its merge base in `.claude/harness-base/`: `apply.mjs` moves it into `.claude/harness.json` and deletes the folder. A project that lists `jscpd`: `apply.mjs` renames it to `dupes`. A project from before 1.1 lists modules by kind of check (`types`, `unused`, `unit`, `e2e`, `imports`, `best-practices`, `resilience`): `apply.mjs` renames each to its tools (`renamed` in the catalog, such as `unused` to `knip`, `vulture` and `deptry`), keeps those that apply to the project's stacks, and adds the required modules it lacks (such as `prettier`, `tsc` and `file-size`); the check names stay the same; nothing to ask. A project from before 0.29 has `.claude/harness.md`: `apply.mjs` writes `.claude/rules/harness/harness.md` instead; remove the `@.claude/harness.md` line from `CLAUDE.md` if the merge left it.
3. Ask which stacks the project uses (`AskUserQuestion`, `multiSelect: true`, one option per entry in `stacks`, its `description` as the label, such as "React (Vite)"). A stack is detected when its `detect` matches: a `package.json` dependency, or a file that exists (`pyproject.toml` for Python, `Cargo.toml` for Rust, `Package.swift`, `project.yml` or an `*.xcodeproj` for Swift, `settings.gradle.kts` or `settings.gradle` for Android). List the detected ones first, marked "(detected)"; of `nextjs` and `react`, only `nextjs` is detected, since a Next.js project has both. `node` is also detected when `package.json` has neither `react` nor `next` in its dependencies, or when there is no `package.json` and git tracks `.js`, `.mjs`, `.cjs` or `.ts` files outside `node_modules` and outside hidden folders (`git ls-files`; a path with a segment starting with `.`, such as `.claude/` or `.github/`, does not count: those are tool scripts, not the project's code); never when `react` or `nextjs` is detected, as it excludes both. `electron` is detected when `desktop/package.json` lists `electron` in its dependencies or devDependencies. It is an add-on stack: it needs a non-add-on `js` stack beside it (`react`, `nextjs` or `node`). When the user picks `electron` with none, with Python alone or by itself, add `node` and say so. On an update, the `stacks` in `.claude/harness.json` are the detected ones. A stack cannot be chosen with one it `excludes`: when the user picks both, keep the one that excludes the other (`nextjs` over `react`) and say so. The stacks decide which modules apply and which version of each module's files is installed.
   A Next.js app can also sit in a folder of a project that is not Next.js at the root (a Node or Python project with a web app in `apps/web`). Look for it unless the root is Next.js: `git ls-files '*package.json'`, at most three levels deep, not the root file, whose `dependencies` or `devDependencies` have `next`. With one found, ask with `AskUserQuestion`: "Next.js app in `<folder>`: add it as a folder app?". With several, ask once "Which Next.js app folder to add?" (one folder, or none). The answer goes to `stackFolders.nextjs` in the run command (section 3) and `nextjs` joins the stacks. A folder app needs a `js` stack at the root (the root tools run through its `package.json`): when the chosen stacks have none (Python alone), add `node` and say so, as for `electron`. On an update, the `stackFolders` in `.claude/harness.json` are kept.
4. For each stack, check that the code sits where the harness configs look (Prettier, tests, the linter, the rules): its `srcDirs` in the catalog (`app/` and `lib/` for Next.js, `src/` for React). `electron` has `desktop/src`, not asked. Ask the user for the folders when the code sits elsewhere, and send them as `srcDirs` (stack: folders) in the run command (section 3); on an update, the ones in `.claude/harness.json` stay. A Next.js project is found in either layout of `structure-nextjs.md`: at the root (`app/`, `components/`, `lib/`), or in `src/` when `src/app/` exists, and `apply.mjs` picks its `srcDirs` from that. With the `src/` layout and `tailwind`, set `tailwindStylesheet` in `.prettierrc.json` to the stylesheet in `src/app/` after step 3.
5. **Python** (the `python` stack):
   1. Check that `uv` is installed (`uv --version`). Without it, stop and tell the user to install it (https://docs.astral.sh/uv/): the harness runs every Python tool through `uv`.
   2. Find the Python folders: the top-level folders that hold `.py` files, not `tests`, `.venv` or other virtual environments, build or generated output, or folders git ignores. Loose `.py` files at the root are not a folder: ruff and basedpyright still check them, the folder-based checks (vulture, file size, duplicates) do not. Show the list and ask the user to confirm or change it. Always send it as `srcDirs.python` in the run command (section 3), on an update too when it changes: the stack has no default, and with none the checks scan the whole project, `.venv` included.
6. **Node** (the `node` stack):
   1. Find the Node folders: the top-level folders that hold `.js`, `.mjs`, `.cjs` or `.ts` files git tracks, not `node_modules`, `dist` or other build output, tests-only folders, or folders git ignores. Loose files at the root are not a folder: Prettier, oxlint, knip and Vitest still check them, the duplicates check does not. Show the list and ask the user to confirm or change it, and send it as `srcDirs.node` in the run command (section 3), on an update too when it changes; with none, the duplicates check scans the JS, TS and Python code of the whole project, the harness's own scripts included.
   2. Without a `package.json`, say that `apply.mjs` creates a minimal one (`{"name": "<folder>", "private": true}`) to hold the scripts and dev dependencies, and that `node_modules` comes with it.
7. **Electron** (the `electron` stack):
   1. Stop on a pnpm project (`pnpm-lock.yaml`): `apply.mjs` fails on pnpm with `electron`, since the desktop app is an npm workspace. Tell the user and leave `electron` out.
   2. Check that the root `tsconfig.json` (if any) does not take in `desktop/`: its `include` must not cover it. When it does, or has no `include`, add `"exclude": ["desktop"]` (the desktop app has its own `tsc -b` setup).
   3. Say that `apply.mjs` adds `desktop` to the root `package.json` `workspaces` and, without a `desktop/package.json`, creates one from the root's name (`<name>-desktop`, `productName` `<name>`); the user renames the app there. The first `npm run app:dev` downloads the Electron binary (about 100 MB, needs network). Say too that the window is the app's own React UI in `desktop/src/renderer/`: the harness writes configs, scripts, checks and rules, not app code.
8. **Next.js app in a folder** (`stackFolders.nextjs`):
   1. Stop on a pnpm project (root or folder): `apply.mjs` fails on pnpm with a folder app, since the folder keeps its own npm install. Tell the user and leave the folder app out. It fails too with `electron`; leave one of them out.
   2. Check that the root `tsconfig.json` (if any) does not take in the folder: as for `desktop/`, its `include` must not cover it. When it does, or has no `include`, add the folder to its `exclude` (the app has its own `tsc`).
   3. Say what `apply.mjs` does there: the folder gets the Next.js modules' files, its `package.json` scripts and dev dependencies (its own scripts, such as `dev` and `build`, stay; the port is added to `dev` once), and its own checks named `<check>-nextjs`, which run with `npm --prefix <folder>`. Its rules go to `.claude/rules/harness/nextjs/` and apply to files under the folder. The root checks and their config leave the folder out. The port is in `stackPorts` of `.claude/harness.json`. The root modules (formatting, commits, security and so on) stay at the root and cover the folder too. With `ci`, CI does not run the folder's checks yet: say so.

9. **Rust** (the `rust` stack): check `cargo --version`, in `~/.cargo/bin` too (the hooks look there). Without it, stop and tell the user to install Rust (https://rustup.rs). Its `srcDirs` are only for rules: Cargo finds the code itself. With `cargo-test`, time `cargo test` once it is built: over about two minutes is too slow for the end of every turn, so tell the user and add `cargo-test` to `skipChecks`; the feature skill still runs all tests before the last commit.
10. **Swift** (the `swift` stack): check `xcodebuild -version`; without Xcode, stop and tell the user to install it. With `project.yml`, check `xcodegen --version` (`brew install xcodegen`). An Xcode project needs an iPhone simulator: when `xcrun simctl list devices available` lists none, say that `xcodebuild -downloadPlatform iOS` downloads it (several GB) and run it once the user agrees. When the scheme to build is not named like the project, set `SWIFT_SCHEME` (and `SWIFT_DESTINATION` for anything but an iPhone simulator) in the `env` of the settings file. With `swift-test`, time the tests once built: over about two minutes is too slow for the end of every turn, so tell the user and add `swift-test` to `skipChecks`. `swift-format` comes only with a `.swift-format` file; do not add one to a project that is not the user's.
11. **Android** (the `android` stack): check `java -version` and that the SDK is found (`ANDROID_HOME`, or `sdk.dir` in `local.properties`); without them, stop and tell the user to install Android Studio. The project needs its `./gradlew`. With product flavors, or modules without Android, set `ANDROID_BUILD_TASKS`, `ANDROID_TEST_TASKS` and `ANDROID_LINT_TASKS` in the `env` of the settings file. With `android-test` or `android-lint`, time them once built: over about two minutes is too slow for the end of every turn, so tell the user and add it to `skipChecks`. `ktlint` needs `brew install ktlint`; leave it out of a project that is not the user's unless it already uses ktlint.

### Local mode

The `local` module, for a repository that is not the user's (a fork, a clone of someone's project): the harness writes only `.claude/` files git does not track, its settings go into `.claude/settings.local.json`, and what git ignores into `.git/info/exclude`, so no commit or pull request shows it. Install it when the user says the project is someone else's or that nothing in it may change. Ask, when `git remote -v` shows an `upstream` or `gh repo view --json isFork` says it is a fork and the user did not say: "Only on this computer" (recommended) or "In the project's files". With it:

- Only the stacks with `local: true` in the catalog work (`rust`, `swift` and `android` now); `apply.mjs` fails on the others before it writes anything.
- Leave the modules with `tracked: true` out of the questions: they work only through files in git, and `apply.mjs` drops them.
- Do not ask where skills go: always once on this computer.
- Take the checks from the project's CI: when it does not run the linter or build, tests or the format check, or they fail on the untouched code, add those checks to `skipChecks` instead of fixing the code.
- In step 4 skip `CLAUDE.md`, the commit and the audit offer. End with `git status --short`: it must print nothing the harness wrote.
- It cannot be turned on or off on an update: the harness is removed first.

## 2. Choose modules

A module **applies** when its `stacks`, or else its group's `stacks` (every stack when `null`), include a chosen stack or its language. Install and ask about only the modules that apply. Mark each:

- **required:** always installed; do not ask.
- **auto** (such as `tailwind`, or `next-docs` when `node_modules/next/dist/docs` exists): installed exactly when its `detect` matches, checked again on every update; do not ask.
- **linter:** chosen as below; not a checkbox.
- **suggested:** its `detect` matches `package.json`, or it is `recommended` and has no `detect`.
- **offered:** the rest, unselected.

Say in one line which required, auto and linter modules go in. Ask about the suggested and offered ones with `AskUserQuestion`, `multiSelect: true`, one question per group with a module that applies, in the order of `groups`:

- Header: the group in a word or two (Shared, JavaScript, Web, Next.js, Node, Python, Rust, Swift, Android), within the header limit; the question names the group's stacks (its `description`).
- Options: the group's modules to ask about, in catalog order. Each option: the module id as label, its `description` as description (add what it brings in a few words, such as "plugin superpowers, rule plan-execution"); put "(suggested)" or "(installed)" after the label where it applies.
- More than 4: split the group over the fewest questions that hold them (5: 3 and 2; 8: 4 and 4), in catalog order, cutting between two categories where the counts allow; each question names the kinds of check in it, and its header adds a part number (Shared 1/2).
- Exactly 1: no question of its own. Add it, after any split, to a question with fewer than 4 options: first one of a group of the same language (a Node module goes with JavaScript), else the group before it in `groups` order; name both groups in that question. With no such question, say whether it goes in (in when suggested) and let the user change that.
- None: no question.
- Up to 4 questions per call; a second call for the rest.

On an update, the installed modules are the starting point; say what removing one does (its files, scripts, settings, plugins and MCP servers go; npm packages stay). The Claude Code hooks are not a module's: they come from this plugin. On an update from a version that copied them into the project, apply.mjs removes the copies (and their entries in `.claude/settings.json`) that the project did not edit, and keeps an edited copy with its entry, which it says in its output; mention those to the user.

Exactly one `linter` module is installed per stack: choose the one the project already uses (its `detect`), else the stack's `linter`. Only a stack where two linter modules apply has a choice (React and Next.js: `eslint` from the web group, `oxlint` from the JavaScript group); ask it, as its own question, only when the project has both or the user wants the other. `apply.mjs` fails with `choose one linter for <stack> of <...>` when a stack has none or several; ask then and run it again. With a folder app the linter is chosen per place: the root stacks pick among the linters that apply to them (`oxlint` for `node`), the folder app among those that apply to `nextjs`. Send both ids in `modules` (such as `oxlint` and `eslint`): the folder keeps `eslint` (its default, with the Next.js plugin and boundaries) and the root keeps `oxlint`; with only `oxlint` in the list the folder uses `oxlint` too. Ask the folder's linter as its own question when the project has both or the user wants the other.

Skills come with their modules, but only where the project needs them: a skill entry in the catalog may carry a `when` (files, libraries or `dependencies` the project must have, such as a server framework for `nodejs-backend-patterns` or an HTTP client for `python-resilience`) and an `unless` (such as a retry library in the `libraries` answers), and `apply.mjs` checks both; ask nothing about them. A module with `by.<stack>.detect.imports` (`sqlite`) applies to a stack only when that stack's code imports the tool, and its rules' `paths` are narrowed to the folders that do; a module that matches no stack yet is kept in `waiting` in `.claude/harness.json`, with a note, and gets its files when a later update finds the code.

**`shell-practices`**: suggest it when git tracks shell scripts (`git ls-files '*.sh' '*.bash'` lists any), else leave it out of the questions.

**`ui-check`**: suggest it when the project has a user interface (a web, desktop or mobile app), else leave it out of the questions. Its hook finds the files that draw the interface by itself, by the `ui` of each stack in the catalog; ask nothing about them. Only when the project draws its interface in a way those miss (a UI library that is not in the `pattern`, another kind of template), send `uiPaths` in the run command (section 3): git pathspecs from the top folder that replace the whole detection, where `*` also matches `/`. Name folders and extensions, never single screens: a new screen would be missed. `"uiPaths": null` goes back to the detection.

**Optional skills:** the catalog entries with `"optional": true` (`python-error-handling`, `python-project-structure`, `python-anti-patterns`, `rust-async-patterns` for async code on Tokio, `swiftdata-pro` for SwiftData, `navigation-3` for Navigation 3) are installed only when the user ticks them. On an install, and on an update when `.claude/harness.json` has no `optionalSkills`, ask one `AskUserQuestion`: header "Optional", `multiSelect: true`, one option per optional skill of the chosen stacks, the description saying what the skill covers, and a last option "None of them" (in each question, when they are split over several). With only one such skill: `multiSelect: false`, "Install" or "Skip". Pass the ticked ones as `"optionalSkills": [...]` (an empty list when none). A project that lists one of them in `skills` but has no `optionalSkills` yet is asked once on update, the other way round: "Which optional skills to remove?", one option per optional skill it has, label "Remove <skill>", and a last option "Keep them all" (a `multiSelect` question needs at least one tick). With only one: `multiSelect: false`, "Remove" or "Keep". Never ask "which to keep". Pass the unticked ones as `optionalSkills`.

**Removed skills:** `removedSkills` in `.claude/harness.json` lists skills the user removed as unused (the update skill's unused-skills step). `apply.mjs` never installs them, optional or not, and keeps the list on every run. Do not offer them in any question; add one back only when the user asks for it, by passing `removedSkills` without it (and, for an optional skill, `optionalSkills` with it).

**`import-linter`** (Python): offer it only when the package has a units subpackage with two or more units, or the Python folders hold two or more top-level packages. The package must also import: `uv run python -c "import <package>"` succeeds. If it does not, say the project needs a build system first (see `structure-python.md`) and leave the module out.

The default contracts below apply when there is a units subpackage. With several top-level packages and no units subpackage, write `root_packages` (list them) in place of `root_package`, ask "which package must never import which", and write one `forbidden` contract per answer.

Propose these default contracts in `.importlinter` at the root, which the project owns:

- `forbidden`: shared never imports units.
- `acyclic_siblings`: no cycles between units.
- `independence`: units never import each other. Offer it as an option, since it is stricter than `structure.md`'s default.

The user confirms the units and shared package names. "Which package must never import which" stays for other pairs, one `forbidden` contract per answer.

```ini
[importlinter]
root_package = <package>

[importlinter:contract:shared-not-units]
name = Shared code never imports a unit
type = forbidden
source_modules =
    <package>.<shared>
forbidden_modules =
    <package>.<units>

[importlinter:contract:units-acyclic]
name = No cycles between units
type = acyclic_siblings
ancestors =
    <package>.<units>
```

Violations that exist at install go into the contract's `ignore_imports`, so only new ones fail. Do it in this order: write `.importlinter`, run `uv run lint-imports`, add each `<importer> -> <imported>` line under the BROKEN contracts to `ignore_imports` (the exact pair, such as `app.shared.s -> app.features.a`, not its parent package), and run again until every contract is KEPT. For a chain in the BROKEN output (the first line starts in the source package, the next lines are indented), add its first line, the import written in the source package. Tell the user how many were added.

With no contract wanted, leave `import-linter` out. On an update, a `.importlinter` already there stays as it is. A project whose `pyproject.toml` has `[tool.importlinter]` already has its contracts: install `import-linter` without asking, and write no `.importlinter`, which import-linter would read instead.

**`dependency-cruiser`** (Node): offer it only when the source folders have a units folder: a folder of two or more folders, each holding code. A units folder anywhere counts, not only under `src/` (such as `bot/handlers/`). Show the units and shared folders you found, ask the user to confirm, and write them into the `UNITS` and `SHARED` lines at the top of `.dependency-cruiser.cjs`, using only non-capturing groups `(?:...)`: a `(...)` group breaks the rules. With no units folder, leave the module out and say why.

After step 3 writes the file (not before: apply would treat a file written earlier as the project's own), and only when the module is newly installed (setup, or an update that adds it), edit the constants, then check that they match files: run `npx depcruise {srcDirs} --config .dependency-cruiser.cjs --output-type json` and count the modules whose `source` matches `UNITS`. With none, the check would pass on everything: fix the constant before going on. The packages need a supported Node, which the "Node version" check covers before step 3. The install records the baseline against the default `UNITS` and `SHARED`, so once the constants match, re-record it with `npm run deps:baseline` (it rewrites `.dependency-cruiser-known-violations.json`) and say how many violations it recorded; only new ones fail. On any other update never re-record the baseline: it would absorb new violations. `apply.mjs` merges the config's template changes; the project's constants stay.

**`i18n`**: after step 3 writes `.eloqnt/config.ts`, and only when the module is newly installed, fill it in from the project:

- `messages.path`: the template's `locales` (`src/locales` with a `src` folder) stays when the message files are there; when they are elsewhere, the project's folder, with `{locale}` and `{namespace}` where the files are split into a folder per language and a file per namespace (`./locales/{locale}/{namespace}`).
- `messages.sourceLocale`: the language the texts are written in first (next-intl's `defaultLocale`, i18next's `fallbackLng`).
- `messages.format`: by the library in `package.json`, not the stack: `"json"` for next-intl; `{ codec: "@eloqnt/format-i18next-json", extension: ".json" }` for i18next, which needs that package (`apply.mjs` installs it on React only; install it on Next.js).
- `srcPath`: with next-intl, the `srcDirs` of `.claude/harness.json`; with i18next, remove it.

Then run `npm run i18n:check`. A group of keys that code uses where eloqnt cannot see (a JSON import, a `t` passed as an argument) shows as `orphan-message`: turn the rule off for that group only, in `lint.overrides` (`{ keys: "Release.*", rules: { "orphan-message": "off" } }`), with a comment saying where it is used. Show the user the other errors; do not turn their rules off.

**`releases`**: offer it only when the project has no release tool of its own (none of `.release-please-manifest.json`, `.releaserc*`, `release.config.*`, `.changeset/`) and every tag matches `v*.*.*` (`git tag --list`); a user who asks for it gets it anyway. When `package.json` and `pyproject.toml` both have a version and the two differ, say so and ask which to keep before installing `releases`, then set the other to it: the release stops on different versions, so every push of the default branch would be blocked. With `releases`, ask `releaseOn` in the user's language: release on a push of the default branch (`push`, the default) or only by hand with the `release` script (`manual`).

**`playwright`**: with it, and with `ci`, ask `e2eOn` in the user's language: the whole end-to-end suite before every push (`push`, the default), on CI (`ci`: before a push only the test files changed since the remote's commit, and CI runs them all after it), or on CI but not after every push (`ci-weekly`: the same before a push, and CI runs them all on pull requests, every Monday and by hand). First check `gh repo view --json visibility`: in a public repository Actions minutes are free, so of the two CI answers recommend `ci`; in a private one they are limited (2,000 a month on GitHub Free, shared by all the account's private repositories), so say so and recommend `ci-weekly` when the suite takes more than a few minutes, adding that a test broken by a push to `main` may then show up only on Monday. Say that both CI answers free the computer at push time but report a failure only after the push, and that CI then needs every secret the tests read as a repository secret named `E2E_<NAME>`, added as `<NAME>: ${{ secrets.E2E_<NAME> }}` to the `env:` of the end-to-end step in `.github/workflows/ci.yml` (no other repository secret reaches the runner): for a service with real data, a separate store for the tests, not the production one. Ask it on an install, on an update when `.claude/harness.json` has no `e2eOn`, and whenever the user wants to switch. Without `ci`, `e2eOn` stays `push`.

**`editor`**: with it, ask `editor` with `AskUserQuestion`, `multiSelect: true`, in the user's language: "Group config files" (`nest`: lockfiles and tool configs under `package.json`, `pyproject.toml` and `.gitignore` in the file tree) and "Hide cache folders" (`hide`); in the second option's description, list the folders from the module's `editor.hide` for the chosen languages that exist in the project, and say the editor also stops watching them and `.claude/worktrees/`, which saves CPU. Both are the default; on an update, ask only when the user wants to change them. Nothing chosen: leave the module out. A note that a project's pattern stays (its own `package.json` nesting, say) is a kept value: show both and ask which to keep, or join the two lists.

**`env-sync`**: it reads the code of the `srcDirs` only, and never the paths listed in `.harness-env-sync-ignore` at the root (one path pattern per line, `#` for comments; a `$NAME` line is a variable no env file needs, one only the tests or the system set), a file the project owns and edits by hand; `apply.mjs` never writes it. When the module is newly installed and the file is missing, look for vendored folders inside the `srcDirs` (the skill folders `skills-lock.json` lists, other copied-in code) and ask with `AskUserQuestion`, `multiSelect: true`, which to leave out of the check; write the chosen ones there (`.claude/skills/<name>`, or a shared prefix with `*`), and create no file when none is chosen.

Ask about `skipChecks` only when the user asks to turn a check off, or in step 4.

### Where skills go

Other authors' skills (the modules' `skills` in the catalog, such as `python-code-style` or `frontend-design`) go into one of two places. Ask on an install, and on an update when `.claude/harness.json` has no `skillsScope`, with `AskUserQuestion` in the user's language, header "Skills":

- "In this project (recommended)": skill folders in `.claude/skills/`, in git; works for teammates, cloud sessions, CI and Codex. Answer `"skillsScope": "project"`.
- "Once on this computer": one copy in `~/.claude/skills/`, off everywhere, on here; no skill folders in the project; writes to `~/.claude/settings.json`. The off hides a skill of the same name in any project whose settings do not turn it on: a project without the harness, or with a harness older than this one, that keeps such a skill in its own `.claude/skills/`. Answer `"skillsScope": "user"`.

Then list the skills an enabled plugin already brings under the same name: `claude plugin list --json`, and the `skills/` folder of each enabled plugin. Ask per skill: "Install the harness one too" or "Use the plugin's"; the second goes into `skipSkills`. Never turn the user's plugin off.

### Plugins

`feature-workflow` brings the Superpowers plugin and `context7` the Context7 plugin (the modules' `plugins` in the catalog). Each is installed once for the user and enabled in the project's `.claude/settings.json`. Before the run, find what the user already has, and ask nothing when there is no clash:

- `claude plugin list --json`: a plugin of the same name from another marketplace (`superpowers@obra`) is used instead: answer `"pluginIds": {"superpowers": "superpowers@obra"}`.
- `claude mcp list`: a `context7` server that the harness did not write (not in `.claude/harness.json` `mcp`; `claude mcp get context7` names its scope). Keep only one Context7: a plugin installed for the user stays on in every project. Ask: "Remove the server, use the plugin" (recommended; run `claude mcp remove context7 -s <scope>`, and the plugin is installed) or "Keep the server" (answer `"pluginIds": {"context7": false}`; the rule still comes).

### Libraries

With the `libraries` module, settle which library each job uses. The jobs are the `sections` in `<template>/modules/shared/libraries/sections.json` whose `stacks` include a chosen stack or its language and, for a section with `modules`, one of those modules is installed (the SQLite driver comes only with `sqlite`); ask nothing about the others. With a folder app, the React sections (components, forms and the like) are asked too, for the folder: their answers go to `.claude/rules/harness/nextjs/libraries.md`, which wins over the root `libraries.md` for the same job inside the folder. On an update, handle only sections with no answer in `.claude/harness.json` `libraries`; a section that has one keeps it. Do not look for use cases in the code: the rule is about code to come, and a chosen library is not installed, as a project adds it when its first code needs it.

1. Give each section a recommended library, taking the first of these that applies:
   - The section's current answer in `.claude/harness.json` `libraries`.
   - An option found in `package.json` (`dependencies` or `devDependencies`; a name in `packages` ending in `/` matches a whole scope), or for a Python section in `pyproject.toml` (`[project] dependencies` or a dependency group). With several found, it is the first in the section's order, and the section gets its own question in step 3.
   - An option whose `firstWhen` matches another section's library, such as Base UI for notifications when components use Base UI. In step 3 the answer already given counts, not the recommendation.
   - The section's first option; "No library" for a section with no options (the platform covers it, such as `fetch` for HTTP on Node).
2. Show the whole list in one `AskUserQuestion`, in the user's language and with nothing else in the question: "Recommended libraries as the project grows: components — shadcn/ui; forms — React Hook Form; ...". Its options are "Accept" and "Change by section". On "Accept", these are the answers, except for sections left for step 3.
3. On "Change by section", ask with `AskUserQuestion`, one question per section, the section's `title` as header, up to 4 questions per call (a second call for the rest). Options, in this order: the recommended library with "(recommended)" after its label, the section's other options in their order, then "No library", described by the section's `platform`. Each option's label is its `name`, its description its `when`. The user names any other library through "Other".

An answer is the option's `id`, `none` for "No library", or the name the user gave.

### Node version

With a `js` stack, run this after the modules are chosen and before step 3 ("Run the template"), so a check that cannot run is never installed unnoticed.

1. Read `node --version` and the version the project wants (`.nvmrc`, `.node-version`, `engines.node`).
2. For each chosen module with npm packages, read each package's `engines.node` for the version that is installed (`package.json` or the lockfile) or that npm would install; `npm view <package> engines.node` reads `latest` and can raise a false alarm when npm would pick a fitting version.
3. When the running Node is outside a range, say which tool and which range, and offer these in this order:
   - Switch Node: write `.nvmrc`, and with nvm run `nvm install <v>` and `nvm alias default <v>`. The hooks then run on that version (`node-version.sh` puts an nvm or fnm install of it first on PATH); volta and mise switch through their shims.
   - Pin the newest major of the tool that supports this Node (found with `npm view <package>@<major> engines.node`), installed before step 3 (`npm install -D <package>@<major>`, or the project's package manager).
   - Leave the module out.
   - Keep the module and add its check to `skipChecks` until Node changes. This does not work for a module whose `install` command runs the tool (`dependency-cruiser`): `apply.mjs` stops at the first failed install command, `skipChecks` does not cover it, and the baseline file is never created. Pin it or leave it out.
4. When `.nvmrc` and the running Node differ, say that hooks and checks run on the `.nvmrc` version when nvm or fnm has it installed, else on the one in `PATH`.

## 3. Run the template

```bash
node <template>/tasks/apply.mjs '{"stacks": ["<stack>", ...], "srcDirs": {"<stack>": ["<folder>", ...]}, "stackFolders": {"nextjs": "<folder>"}, "modules": [...], "skipChecks": [...], "docsLanguage": "<language>", "releaseOn": "<push or manual>", "e2eOn": "<push, ci or ci-weekly>", "editor": ["nest", "hide"], "libraries": {"<section id>": "<answer>"}, "skillsScope": "<project or user>", "skipSkills": [...], "optionalSkills": [...], "removedSkills": [...], "pluginIds": {"<name>": "<id>" or false}}'
```

On an update, leave out the answers that do not change; they keep their values from `.claude/harness.json`. `docsLanguage` is the language of specs and plans (default English); ask if the project's docs do not show it. The dev server port, which the hooks and the end-to-end tests use, is the one the project's `dev` script sets (`--port` or `-p`), else one `apply.mjs` derives from the folder name (3000–3999) and adds to the `dev` script, so projects on one machine rarely share it. To change it, change the `dev` script.

The script writes each module's files, merges its `scripts` into `package.json`, its `settings` into `.claude/settings.json` (the project's own keys stay), its `gitignore` lines into `.gitignore` (lines the project has are not added again), takes back what a removed module added, writes `.claude/harness.json` and `.claude/rules/harness/harness.md`, installs missing npm packages and Python dev dependencies (`uv add --dev`), and runs each `install` command whose `creates` paths are not all there (one without `creates` runs every time). Each skill is installed with `npx skills add` into `.claude/skills/`, or with `-g` into `~/.claude/skills/` in `user` scope, once its security audits on skills.sh pass (one an audit fails or rates high risk is not installed); there a skill the harness installs is listed in `~/.claude/codebase-harness/skills.json` and set to `"off"` in `~/.claude/settings.json` (unless that key is already there), and in both scopes every chosen skill is set to `"on"` in the project's `.claude/settings.json`, so an off on this machine does not hide it. A skill the user installed in `~/.claude/skills/` is left as it is. Each plugin not yet installed for the user is installed with `claude plugin install <id> --scope user` (only the catalog's id; one the user picked is already installed) and enabled in `.claude/settings.json` `enabledPlugins`.

Then read the `harness:` lines it printed, `git status` and `git diff`:

- **Kept values:** a JSON module file both sides changed at one key keeps the project's value (a note names the key); set the harness one when it should win.
- **Merge conflicts:** a file with `<<<<<<< project` markers (JSON files merge by key and ignore files keep both sides' lines, so neither gets them). Resolve each so both the project's change and the harness change survive; ask the user when the two contradict.
- **The same file under another name:** the project's `eslint.config.js` for the harness `eslint.config.mjs` (the tool reads only one). Merge the harness version (`.claude/harness-merge/<path>`) into the project's file and rename it to the harness name (fix its syntax if the new extension needs it, such as `module.exports` in a `.mjs` file). When both files are there, merge the other into the harness one and delete it.
- **Files the project had before the harness:** a file the project already had is left as it was, with the harness version in `.claude/harness-merge/<path>`. Merge the harness version into the project's file, asking the user where they contradict; the next update merges from the harness version, which `apply.mjs` keeps in `.claude/harness.json`. For `CLAUDE.md`, `.claude/rules/harness/harness.md` lists the commands and the other files in `.claude/rules/` the rest, so if `CLAUDE.md` repeats any of these, ask the user before removing it.
- **`.githooks/pre-push`** is now a dispatcher: take the harness version as is and move the project's own steps into an executable `.githooks/pre-push.local`, which it runs last; the playwright tests live in `.githooks/pre-push.d/playwright`.
- **Settings in `pyproject.toml`:** a line such as `pyproject.toml has [tool.ruff]; ruff.toml now wins` means the tool now reads the harness file, not that section. Move each of the project's settings from the section into the named file, asking the user where the two contradict, then delete the section.
- **Rules moved into `.claude/rules/harness/`:** a note `moved to .claude/rules/harness/<name>.md` means the rule was moved there with the project's edits kept. Grep the project's `CLAUDE.md`, `AGENTS.md`, skills and docs for the old `.claude/rules/<name>.md` paths of the harness rules and update them. A note that both paths exist means the old file stays: merge it into the new one and delete it.
- When every file is merged, delete `.claude/harness-merge/`.
- **Kept files:** a file no module needs any more stays when the project edited it. Ask the user whether to delete it.
- **Kept values:** a `package.json` script or `.claude/settings.json` value the project set differently (such as `"prepare": "husky"` or its own `lint`) stays the project's, and the harness one is printed. Ask the user: keep the project's (the checks then run it), or set the harness one; a value equal to the harness one becomes the harness's on the next run.
- **Skills not installed:** a note `not installed, its skills.sh audit failed` names the audits. Tell the user, and offer to add the skill to `skipSkills`, or to install it by hand when they trust it. A note `installed unchecked` only says skills.sh had no audit for it.
- **Git hooks elsewhere:** when git runs its hooks from another folder (husky's `.husky/`), the harness git hooks in `.githooks/` do not run. Offer to call each from the project's hook of the same name (such as `.githooks/commit-msg "$1"` in `.husky/commit-msg`).

## 4. Finish

With `local`, steps 4, 6 and 8 do not apply.

1. **MCP and plugins:** for each server in `.claude/harness.json` `mcp`, check `claude mcp list`; for each id in `.claude/settings.json` `enabledPlugins`, check `claude plugin list --json`. A server that needs sign-in: tell the user to run `/mcp`.
2. **Typed links (`nextjs` stack with TypeScript):** if `next.config` has no `typedRoutes: true`, add it, so the type check rejects a link to a page that does not exist. Run `npm run typecheck` and fix each link it flags: an address written in the code gets the type `Route` from `next`; only an address built at run time (from the current page, say) is cast with `as Route`. Commit this on its own.
3. **Checks:** run the package install (`npm install`, or `pnpm install` when the project has `pnpm-lock.yaml`; `uv sync` for Python), then the `check` script (`bash .claude/hooks/check-all.sh --force` in a project with no `package.json`). When a check fails on code the harness did not touch (for example `dupes` in an old project), ask: fix it now, or turn the check off (rerun step 3 with the check's name added to `skipChecks`).
4. **`CLAUDE.md`:** if "What this is" or "Architecture" still hold the `<...>` placeholders, read the project (`package.json`, README, folders, main modules) and write them, then show the user what you wrote.
5. **Old skill copies:**
   - For each note `.claude/skills/feature-workflow/...` or `.claude/skills/improve-harness/...` (the project edited its old copy), ask per folder with `AskUserQuestion`: "Delete" or "Keep". Say the plugin's version (`/codebase-harness:feature`, `/codebase-harness:self-improve`) is the one that runs now.
   - For each note `.claude/skills/<skill>: the copy in ~/.claude/skills wins` or `.claude/skills/<skill>: no module needs it here any more`, ask per folder: "Delete" or "Keep".
   - A note `.claude/skills/<skill>: no module needs it here any more` for an optional skill the user left unticked (or declined on update) is deleted without a second question; say so. In `user` scope such a skill is only turned off for the project; the copy on the machine stays.
   - On "Delete", remove the folder and its entry in `skills-lock.json`, so step 6 commits the removal with the harness files.
   - An update of a project set up with the old `ctx7` installer: list `.claude/skills/context7-mcp` (its note above) and ask "Remove" or "Keep", saying the Context7 plugin now gives Claude the same docs (a `context7` server the harness did not write was asked about before the run, under "Plugins"). The old `.claude/rules/harness/context7.md` is replaced by the module's rule; when `git diff` shows the project had changed it, show the old text and ask whether to keep any of it.
   - For the note `machine skills the harness owns: <names>`, ask per skill: "Remove from this computer" or "Keep", saying that other projects in `user` scope use the same copy. On "Remove", delete `~/.claude/skills/<skill>`, its `skillOverrides` key in `~/.claude/settings.json` and its name in `~/.claude/codebase-harness/skills.json`.
6. **Commit** only the files the harness wrote or you merged (including the removal of `.claude/harness-base/` in a project from before 0.28), with the message `chore(harness): install harness <version>` or `chore(harness): update harness to <version>`.
7. Tell the user, in short: modules installed or removed, version, what still needs them (`/mcp` sign-in, a conflict you could not merge).
8. **Audit offer (an install into a project that already has code):** when git tracks source files in the chosen stacks' `srcDirs` (`git ls-files -- <srcDirs>` lists any; for a stack with empty `srcDirs`, when git tracks files of its language), ask with `AskUserQuestion`, as `../../references/questions.md` says: run `/codebase-harness:audit` now, to check the existing code against the new rules? One question, `multiSelect: false`, header "Audit", options "Audit now" (recommended; runs the audit skill) and "Later" (its description names the command: "run `/codebase-harness:audit` when you want it"). Skip this on an update (the update skill makes its own offer) and in a project with no code yet.

## Improving the harness itself

A fix to a harness-owned file (anything the template writes, or the rules and skills it installs, or the plugin's own hooks in `hooks/`) goes into the template, not only into the project: a fix made only in the project reaches no other one, and may conflict when an update merges the file.

1. Make the change in a checkout of the plugin (`$HARNESS_TEMPLATE`), not in the plugin cache, as its `CLAUDE.md` says: the layout, the conventions, how to try a change and how to release it.
2. Update the project: step 3 with `HARNESS_TEMPLATE` set to that checkout, or once the plugin itself is updated.

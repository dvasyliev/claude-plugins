# codebase-harness

How the plugin is built and how to change it. How to use it is in the plugin's `README.md`.

## Layout

```
.claude-plugin/plugin.json                 name and version
skills/setup/                              /codebase-harness:setup: picks modules, runs apply.mjs, merges what it cannot
skills/update/                             /codebase-harness:update: the same, as an update
skills/libraries/                          /codebase-harness:libraries: chooses or changes the libraries at any time
skills/audit/                              /codebase-harness:audit: checks existing code against the modules' rules, asks what to fix, fixes it
skills/security-audit/                     /codebase-harness:security-audit: runs the security checks on the whole project, fixes what the user picks, offers the Claude Security deep scan
skills/open-source/                        /codebase-harness:open-source: checks history and files for secrets, adds the public-repository files, sets up GitHub
references/questions.md                    how the skills ask questions (AskUserQuestion)
hooks/                                     the Claude Code hooks (hooks.json, run.sh and the scripts), run from the plugin, not copied into projects
modules.json                               every stack and module
modules/<group>/<module>/all/              a module's files for every stack it applies to, at their paths in the project
modules/<group>/<module>/<language>/       its files for one language (js, python), after all/
modules/<group>/<module>/<stack>/          its files for one stack (react, nextjs, python, node, electron), after <language>/
modules/shared/libraries/                  the libraries rule and its sections.json, written by apply.mjs from the answers
tasks/apply.mjs                            writes the chosen modules into the project in the current folder
tasks/skills-audit.mjs                     the security-audit skill's check of the installed skills the project uses on skills.sh
tasks/hidden-text.mjs                      the security-audit skill's search for invisible characters in .claude/, CLAUDE.md, AGENTS.md, .mcp.json and the machine skills the project turns on
tasks/skill-usage.mjs                      the update skill's count of installed skills no session invoked in 14 days (reads ~/.claude/projects transcripts; offers removal, never removes)
tasks/lib/                                 the parts apply.mjs runs, one job per file (answers, choosing modules, files, JSON merge, libraries, installs, ...)
```

## Entities

| Entity | What it is |
|---|---|
| Stack | `modules.json` `stacks`: `react`, `nextjs`, `python`, `node` or `electron` (a project may have several), with its `language` (`js` or `python`), source folders, default linter, the stacks it `excludes` and how to detect it. Picks the `<stack>/` version of each file. An `addon` stack (`electron`) sits beside a non-add-on stack of its language and has a `package`: the npm workspace folder (`desktop`) its scripts, checks and dev dependencies go into. On it a module brings only its `by.<stack>` fields and its `<stack>/` files, never its `all/` or `<language>/` files, so it needs no linter of its own and clashes with no root file. |
| Stack in a folder | Answer `stackFolders`: `{"nextjs": "<folder>"}` (only `nextjs`, relative to the root, no `./` or trailing `/`), for a Next.js app in a folder of a `node` or `python` project. `nextjs` is then chosen with `node` (they exclude each other only at the root). Its modules are written twice: at the root for the root stacks, and in the folder (`<stack>-folder/` layer after `<stack>/`, for files that assume the root, such as `modules/web/playwright/nextjs-folder/playwright.config.ts`); a module with `root: true` (formatting, commits, security, releases, dupes and the like) brings the folder place only its `.claude/rules/` files. Fails with `electron` or pnpm. |
| Group | `modules.json` `groups`: `shared`, `js`, `web`, `nextjs`, `node`, `python`, with the `stacks` its modules apply to (every stack when `null`). The folder a module's files are in, and one setup question. |
| Module | `modules.json` `modules`: one tool or thing a project gets, in a `group` and a `category` (the kind of check: `formatting`, `linting`, `types`, `code-health`, `testing`, ...; a group too big for one setup question splits between categories). Applies to its group's stacks, or to the stacks or languages in its own `stacks` when it has them. Brings files, `scripts` (package.json), `checks` / `fileChecks` (run by the hooks), `settings` (.claude/settings.json), `mcpServers` (.mcp.json), `gitignore` (lines for .gitignore), `editor` (the editor module's `nest` and `hide` lists for .vscode/settings.json), npm `devDependencies`, `install` commands with the paths each `creates` (and the `.mcp.json` servers it adds in `mcp`; one with `when` runs only when one of its `files` exists or a `libraries` answer names its value), and `audit`: the rule files and skill folders the audit skill checks code against. A `checks` entry with a `turnScript` names a faster script (only the tests, files or types the changes affect: `test:changed`, `format:changed`, `basedpyright-changed`, the last two through the `on-changed.sh` helper that `prettier` and `basedpyright` each bring, with equal text) that the Stop hook runs in place of its `script`; the Stop hook starts all checks at once and reports the failing ones in catalog order; the `check` script and the pre-push step `full-tests` (from the modules that use it) run the full one. A `scripts` entry with `root: true` stays in the root `package.json` when its stack is an add-on (`app:dev` runs the desktop `dev`). A `fileChecks` entry on an add-on stack gets `paths` from `apply.mjs` (the `package` folder), and the edit hook runs it only on files under them. `by.<language or stack>` holds any of these fields for one language or stack, merged over the module's own (language first, then stack). |
| Renamed modules | `modules.json` `renamed`: an old module name to its new one, or to an array of them when it split (`types` to `tsc` and `basedpyright`). `apply.mjs` replaces the old names in the stored and the passed `modules`, following a chain to the end, and drops a new name that applies to none of the project's stacks; check names (`skipChecks`) do not change. No old name may also be a module. |
| How a module is chosen | `required` always; `auto` exactly when its `detect` matches (package.json or files); `linter` exactly one per stack (a folder app is its own place: of several linters in `modules` that apply to its stack it keeps the stack's default, so `oxlint` at the root and `eslint` in the folder are both listed); `recommended` suggested; the rest offered, one question per group. |
| Skills and rules only where needed | A `skills` entry may have `when` (`files`, `libraries`, `dependencies` of any package.json, `python` dependencies), `unless` (a `libraries` answer that names a retry library) and `optional: true` (installed only when its name is in the `optionalSkills` answer; the key's presence in harness.json means "asked"). `by.<language or stack>.detect.imports` (`sqlite`) makes a module apply to a stack only when its source folders import the names (`tasks/lib/usage.mjs`); `by.<...>.scopedRules` lists the rule files whose `paths` are narrowed to the folders that import them; a module with no match stays in `waiting`. `skills-*.md` list only installed skills (`onlyInstalledSkills`). |
| Answers | `stacks`, `modules`, `skipChecks`, `optionalSkills`, `removedSkills` (skills the user removed as unused; never installed again until the answer drops them), `docsLanguage`, `libraries`, `releaseOn` (`push` or `manual`, only while `releases` is installed), `e2eOn` (`push` or `ci`, only while `playwright` is installed), `editor` (`nest` and/or `hide`, only while `editor` is installed): passed to `apply.mjs`, kept in `.claude/harness.json`. |

## What apply.mjs writes in a project

Every rule file the harness writes goes under `.claude/rules/harness/` (the project's own rules stay in `.claude/rules/`), and each starts with a comment saying the plugin wrote it. The comment is for people: Claude Code's docs say block-level HTML comments are stripped from `CLAUDE.md` only, and say nothing for rules. Earlier versions wrote the rules to `.claude/rules/`; `apply.mjs` moves them, keeping the project's edits and `base`.

| Path | Purpose |
|---|---|
| module files | Merged with the project's edits against `base` in `.claude/harness.json`: JSON by key (`merge3`), ignore files with `git merge-file --union`, the rest with `git merge-file`. A file the project already had, or has under another extension, is left for the skill to merge (its harness version in `.claude/harness-merge/`). |
| `package.json`, `.claude/settings.json`, `.mcp.json` | The modules' keys are merged in and taken back when their module goes; a value the project set differently stays. |
| `.vscode/settings.json` | With the `editor` module: its `editor.nest` lists as `explorer.fileNesting.patterns` and its `editor.hide` globs as `files.exclude` and, with `/**` added and `editor.watchExclude` (`.claude/worktrees/**`), as `files.watcherExclude` so the editor does not watch them, for the parts in the `editor` answer, merged like `.claude/settings.json`. A file that is not plain JSON (comments) is left as it is, with a note; one the harness created goes when the module goes. |
| `.claude/rules/harness/<stack>/` | With a folder app: its rules, with `paths` lines prefixed by `<folder>/` (a rule with none gets `<folder>/**`), and `libraries.md` from the folder's `libraries` answers. The folder's checks are `<name>-<stack>` (`npm --prefix <folder> run -s <script>`, file checks with `paths: ["<folder>/"]`); a root file check with a folder twin gets `exclude: ["<folder>/"]`, which `hooks/format-lint-file.sh` honours. `stackFolders` and `stackPorts` (`{"nextjs": <port>}`, the folder's dev port; the root `port` stays) are kept in `harness.json`. |
| Root ignore lines | With a folder app: `<folder>` in `.oxlintrc.json` `ignorePatterns`, in `vitest.config.mts` `exclude`, `<folder>/**` in `knip.json` `ignore`, `<folder>/.next` and `<folder>/next-env.d.ts` in `.prettierignore`. |
| `.gitignore` | The modules' `gitignore` lines, in one block under a harness comment (the file is created if missing). A line the project already has is not added again; only the lines the harness added go when their module goes. |
| `.claude/harness.json` | Answers, version, the checks the hooks run, what this run wrote, and `base`: the text of each file the harness wrote last, the base for the next merge. |
| `.claude/rules/harness/harness.md` | Installed modules and commands; always loaded, as a rule with no `paths`. |
| `.claude/rules/harness/libraries.md` | With the `libraries` module: `modules/shared/libraries/libraries.md` (`libraries-node.md` on `node`, `libraries-python.md` when no `js` stack is chosen; with both, the Python sections follow under `libraries-python-after-js.md` and `paths` adds `**/*.py`; with `electron`, `paths` adds `desktop/**`) with one section per `sections.json` entry of the chosen stacks (an entry with `modules` only when one of them is installed, such as the SQLite driver with `sqlite`), written from the `libraries` answers, and merged with the project's edits like a module file. |
| `.github/dependabot.yml` | With the `dependency-updates` module: a weekly grouped update for GitHub Actions, npm (a `js` stack) and uv (`python`), each with a 3-day cooldown, merged with the project's edits like a module file. |
| `pyproject.toml` | On `python`: `exclude-newer = "1 day"` under `[tool.uv]`, unless it sets `exclude-newer` already (the `js` counterpart is `core`'s `.npmrc`). Never taken back. |
| `.claude/hooks/check-all.sh`, `node-version.sh` | From the `core` module. Not registered as hooks: the `check` script and CI run `check-all.sh --force`, and CI has no plugin. The Stop hook runs this same file from the plugin's `modules/` folder. |
| `core.hooksPath` | `.githooks` when a module brings git hooks, unless the project runs its hooks from elsewhere (husky). |

The Claude Code hooks are not written into projects. `hooks/hooks.json` registers them (session state, guard, format and lint after an edit, the Stop checks, `context-size`), each through `hooks/run.sh <name>`, which does nothing without `$CLAUDE_PROJECT_DIR/.claude/harness.json`, nothing for `context-size` unless harness.json lists that module, and nothing while the project still registers its own `.claude/hooks/<name>.sh` in its settings (a project not updated yet, or with an edited copy). Project paths come from `CLAUDE_PROJECT_DIR` (the session's start folder, also in a worktree; the worktree is the hook input's `cwd`), the plugin's from the script's own folder. Earlier versions copied the scripts and their settings in; on an update `apply.mjs` takes them back like a removed module's files, and keeps an edited script with its settings entry.

A module that goes takes its files (unless the project edited them), scripts, settings, MCP servers and `.gitignore` lines with it; npm packages stay.

## Conventions

- Plain files, no templating. A file whose text depends on the language or stack gets one version per language or stack (`<language>/`, `<stack>/`). The exceptions are what `apply.mjs` writes from the answers: the two rules, and `.github/dependabot.yml`, which names only the package managers of the chosen stacks.
- Several modules may bring the same file (`.githooks/pre-push` from `playwright`, `releases`, `vitest` and `pytest`) only with equal text; `apply.mjs` refuses otherwise. That file runs each executable `.githooks/pre-push.d/*`, one per module, then `.githooks/pre-push.local`.
- Modules stand alone: no file needs another module to be installed. A step that only applies with another module says so in plain text ("With `playwright`: ...").
- The project's own work wins: edited files are merged, not overwritten; a script, setting or hooks path the project set stays; the harness takes back only what it added.
- `modules.json` lists the modules in the order their checks are reported, cheap ones first, not by group (the Stop hook runs the checks in parallel, so the checks must not write to the same files); the groups' order is that of `groups`.
- Package manager: npm or pnpm, whichever the project has (`pnpm-lock.yaml` means pnpm). Scripts and hooks check for the lockfile and use `pnpm` / `pnpm exec`, else `npm` / `npx`. Prose may write `npm run <script>` or `npx <tool>`; `apply.mjs` adds a line to `.claude/rules/harness/harness.md` that says what to run instead in a pnpm project. Where a step only needs "the script", say "the `check` script".
- Everything in the plugin is written in English.
- Everything added to the plugin (a rule, a skill step, a check, a file or module name) is written for any project, so every project can reuse it: no name of the project, feature, file, route, component or service where the need was found. Name things by their kind (a unit, a service client, a route) and give examples that would fit an app about something else.
- A rule never repeats what an external skill (one a module installs from another repo) says. It holds only a choice among the skill's options, a one-line override where the skill shows what the rule forbids (naming the skill), what no skill covers, and what a check enforces. A rule in a module that does not bring the skill keeps a choice as one bare line. Rules describe best practice, not a project's current layout; the audit brings existing code in line.

## Changing the harness

- New module: an entry in `modules.json` with its `group` and `category`, placed where its checks should run, its files in `modules/<group>/<module>/`. A module whose rules or skills apply to the app's code lists them in `audit`. Another repo's skill is a `skills` entry (`{ "repo": "<owner/repo>", "skill": "<name>" }`, with `when` when it fits only some projects); apply installs it into the project or `~/.claude/skills` by the `skillsScope` answer, unless a security audit on skills.sh fails it. A failure the harness accepts goes in the entry's `accepted` (`[{ "provider", "riskLevel", "why" }]`, with a rule line that guards against what the audit flags); it holds only at that provider and risk level, so a higher risk fails the skill again. The plugin's pre-commit hook (`.githooks/new-skills.mjs`) checks each skill a commit adds the same way, and stops the commit when an audit fails it. A Claude Code plugin is a `plugins` id (`<name>@<marketplace>`), installed for the user and enabled in the project. A tool with its own setup installs with an `install` command, with what it writes in `creates`.
- New stack (Vue, Nuxt, Svelte, Angular): an entry in `modules.json` `stacks`, and a `<stack>/` version of each per-stack file next to the module's `all/`. A stack that lives in a folder of its own beside another (like `electron`) is an `addon` with a `package`, and gets a group of its own modules.
- How to ask questions is written twice, since project files cannot read the plugin's: `references/questions.md` for the plugin's skills and the "Questions" section of the `feature-workflow` rule for projects. Change both together.
- Renamed or split module: an entry in `renamed` (an array for a split), which `apply.mjs` applies. Removed module: a line in the skill's step 1 telling it what to put in its place for projects that still list it.
- Try it on a scratch project with a `package.json`:

  ```bash
  HARNESS_NO_INSTALL=1 node <plugin>/tasks/apply.mjs '{"stacks": ["react"], "modules": ["core", "tsc", "prettier", "oxlint"]}'
  ```

  `HARNESS_NO_INSTALL=1` skips packages and install commands.
- A module file that assumes the root (a path, a script, a config at the root) needs a `<stack>-folder/` variant for the folder place; a module for the whole repository (it checks or rules every folder at once) is marked `root: true` in `modules.json`.
- Release: on push, as the repository's `CLAUDE.md` says (version, `CHANGELOG.md` and tag come from the commits). Projects get it with `claude plugin update`, or right away with `HARNESS_TEMPLATE` set to this folder.

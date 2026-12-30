# Stacks and modules

What `/codebase-harness:setup` can install. Back to the [README](../README.md).

## Stacks

A project can have several stacks. Setup offers the ones it detects, and you get the modules of every stack you pick.

| Stack | For | Linter | Tools |
|---|---|---|---|
| `react` | React (Vite) | oxlint | tsc, Prettier, knip, Vitest |
| `nextjs` | Next.js (App Router); replaces `react` | ESLint | tsc, Prettier, knip, Vitest |
| `node` | Node.js: Express, Fastify, loose scripts; replaces `react` and `nextjs` | oxlint | tsc (when the project has `tsconfig.json`), Prettier, knip, Vitest |
| `python` | Python, with uv | Ruff | basedpyright, vulture, deptry, pytest |
| `rust` | Rust, with Cargo | Clippy | rustfmt, `cargo test` |
| `swift` | Swift: an iOS app (Xcode or XcodeGen) or a Swift package | the compiler (`swift-build`) | `swift test` or `xcodebuild test`, swift-format when the project has `.swift-format` |
| `android` | Android: a Kotlin app built with Gradle | the compiler (`android-build`) | `./gradlew testDebugUnitTest`, ktlint and Android Lint if you pick them |
| `electron` | Electron desktop app in `desktop/`, beside `react`, `nextjs` or `node` (setup adds `node` when none is chosen); npm only | oxlint (its own) | electron-vite, electron-builder, `tsc -b`, oxlint, Vitest |

Some stacks need tools on your computer:

| Stack | Needs |
|---|---|
| `python` | [uv](https://docs.astral.sh/uv/) |
| `rust` | [Cargo](https://rustup.rs) |
| `swift` | Xcode; for an app also an iPhone simulator, and XcodeGen when the project has `project.yml` |
| `android` | A JDK, the Android SDK and the project's `./gradlew`; `brew install ktlint` for the `ktlint` module |

### Local mode

For a project that is not yours, such as a fork: pick the `local` module. Git sees no change: the harness writes only files in `.claude/` that git does not track, keeps its settings in `.claude/settings.local.json`, adds its ignore lines to `.git/info/exclude`, and installs skills once on this computer. The modules that work only through files in git are left out: `editor`, `commitlint`, `pre-commit`, `sync-deps`, `ci`, `releases`, `dependency-updates` and `security` (the security review of each feature and `/codebase-harness:security-audit` still work). Only for `rust`, `swift` and `android` so far.

### A Next.js app in a folder

`nextjs` can also live in a folder (`apps/web`) of a `node` project, with or without `python`, which then keeps its own root. A Python-only project needs the `node` stack too. Setup asks when it finds a `package.json` with `next` in a folder, and keeps the answer as `stackFolders` in `.claude/harness.json`. The folder gets the Next.js modules' files, scripts, dev dependencies and checks (`<check>-nextjs`, run in the folder), and its rules go to `.claude/rules/harness/nextjs/`, applying to files under the folder; the app's own code and scripts stay. The root checks leave the folder out, and modules for the whole repository (formatting, commits, security, releases) stay at the root. It does not work with `electron` or pnpm, and CI does not run the folder's checks yet.

## Modules

Each module is one tool or one set of rules. Modules are grouped by the stacks they are for, and setup asks about one group at a time, only for the groups your stacks use. In the tables:

- **Required:** always on.
- **Recommended:** setup marks it for you.
- **Linter:** you get one linter for each stack.
- **Auto:** turns on by itself when the project uses that tool.
- **Optional:** off unless you pick it.

### Shared

For every stack, unless the row says otherwise.

| Module | What it does for you | Status |
|---|---|---|
| `core` | Formats and checks each file Claude edits. Runs all checks before Claude finishes, and sends Claude back to fix them once for each new set of failing checks. Blocks risky commands, and keeps Claude out of `.env` files and signing keys. Copies env files and packages into a new worktree. Keeps `CLAUDE.md` and the rules under 200 lines, and each instruction in a skill or agent under 500 characters. Gives Claude a rule for where code goes (the structure rule, with more for each stack), each stack's commands (`stack-<name>.md`), and on JavaScript a rule for reusing helpers, not swallowing errors and retrying in one place. At session start it names a Node version that does not match `.nvmrc` or `.node-version`. | Required |
| `feature-workflow` | Claude works in steps: describe the feature, plan it, write tests first, check it in the browser. Offers a separate worktree when another agent or session works in the repo at the same time, or for an experiment. | Recommended |
| `context-size` | Warns before every message once the chat is over 200K tokens, so you `/compact` it or start over with `/clear`. | Recommended |
| `ui-check` | For an app with a user interface: Claude looks at screenshots of every changed state, light and dark, before a feature is done, and shows you a few. Blocks a merge or a push of UI changes to the main branch when there are no newer screenshots. | Suggested when the project has a user interface |
| `local` | [Local mode](#local-mode) for a project that is not yours. Claude follows the project's own style, makes a branch for each feature, and leaves no trace of the harness or of Claude in commits and pull requests. | Optional |
| `editor` | For VS Code, Cursor and Windsurf (`.vscode/settings.json`): groups config files under their package file (`package.json`, `pyproject.toml`, `Cargo.toml`, `Package.swift`, `settings.gradle.kts`) and `.gitignore` in the file tree, and hides cache and build folders. Setup asks which of the two you want. Your own settings stay. | Suggested with a `.vscode/` folder |
| `dupes` | Finds new copied code in JavaScript, TypeScript, Python, Rust, Swift and Kotlin files (jscpd) and stops a commit by Claude that brings it. | Recommended |
| `env-sync` | JavaScript and Python. Fails when `.env.example` and your local env file differ in variables, or the code reads a variable neither has, so the example never goes stale. Reads only names, never values, and only the code in your source folders, minus the paths you list in `.harness-env-sync-ignore` (vendored code); a `$NAME` line there is a variable only your tests set. Gives Claude a rule to keep the two files in one order, name variables after their provider and group them with a comment. | Recommended |
| `commitlint` | Checks that commit messages follow one format. | Recommended |
| `pre-commit` | Before each commit, looks for passwords and keys and checks the changed files. | Recommended |
| `sync-deps` | JavaScript and Python. Runs the package install (`npm install` or `pnpm install`, and `uv sync --inexact` on Python, which keeps the installed extras) for you after a pull or branch switch that changed the lockfile. | Optional |
| `ci` | Runs every check on GitHub (GitHub Actions) on each push to `main` and each pull request, so code pushed without the hooks is checked too. | Recommended |
| `releases` | JavaScript and Python. Makes a release from your commit messages: raises the version, writes `CHANGELOG.md`, commits and tags `vX.Y.Z`. Runs on a push of the default branch, or only when you run `npm run release` (`node .githooks/release.mjs` without a JavaScript stack). After a release the push stops; push again to send the release commit and tag. `SKIP_RELEASE=1` skips it. Without Conventional Commits every release is a patch. Needs Node, and uv 0.7 or newer for Python. Setup offers it only when the project has no release tool of its own. | Optional |
| `dependency-updates` | Dependabot opens a pull request each week with new versions of your packages and GitHub Actions. | Optional |
| `security` | Before each push and on GitHub: checks your GitHub Actions workflows for security holes (zizmor) and mistakes (actionlint), and your app's packages for known vulnerabilities (`npm audit` or `pnpm audit` on JavaScript, `uv audit` on Python, `cargo audit` on Rust when it is installed; `osv-scanner` on Swift and Android when it is installed, from `Package.resolved` and `gradle.lockfile`). `SKIP_VERIFY=1` skips it. Needs the network, and uv for the workflow check (it runs zizmor and actionlint) on any stack. With `feature-workflow`, Claude runs a security review of each feature's changes before it finishes. `/codebase-harness:security-audit` runs all of these checks on the whole project at once, checks the skills the project uses against their security audits on skills.sh, and offers a deep scan of the code with the Claude Security plugin, turned on only for the scan. It also gives Claude security rules for Next.js (checks in every Server Action and route, server-only data access), React (Vite) (`VITE_` variables, the dev server) or a Node server (helmet, rate limits, `trust proxy`). | Recommended |
| `shell-practices` | Gives Claude a guide for safe Bash scripts, and a rule on macOS's old Bash, plain `sh` scripts and ShellCheck. | Suggested when the project has shell scripts |
| `context7` | Lets Claude read the current docs of your libraries, not old ones from memory: the Context7 plugin, installed once on your computer, and a rule for when to use it. | Recommended |
| `libraries` | JavaScript and Python. One chosen library for each job, so Claude does not add new ones. | Recommended |
| `sqlite` | For an app that keeps its data in SQLite, on Node, Next.js or Python (not React (Vite) or Electron): rules for opening the database, transactions, migrations, backups and tests. On Node and Next.js, with `libraries`, you choose the driver (`node:sqlite`, built in, or `better-sqlite3`), and `node:sqlite` brings the `node-sqlite` skill; on Python it is the standard `sqlite3`. Each JavaScript file Claude edits is checked for SQL built from strings (Ruff does it on Python). Keeps the database's side files out of git. | Optional; suggested with `better-sqlite3` |

Two of the plugin's [commands](../README.md#commands) work through the `feature-workflow` module:

| Command | What it does |
|---|---|
| `/codebase-harness:feature` | Builds a feature step by step: spec (deeper for a big feature; "quick" or "deep" overrides), plan, tests first, a check in the browser. Claude uses it on its own for new features. |
| `/codebase-harness:self-improve` | Finds where the harness let Claude down in this chat (a hook that did not run, a rule it ignored) and fixes what you approve. |

Some modules also install skills by other authors (such as `python-code-style` or `frontend-design`) and a rule that says when Claude uses each:

- A skill comes only when the project needs it: `nodejs-backend-patterns` with a server framework, `python-resilience` with an HTTP client and no retry library.
- A few are optional, and setup offers them unticked.
- A skill whose security audit on skills.sh fails is not installed, unless the plugin lists that failure as accepted, with the reason.

Setup asks where they go: into the project's `.claude/skills/` (the default; teammates, cloud sessions and CI get them too), or once on this computer into `~/.claude/skills/`, turned off in `~/.claude/settings.json` and on in each project that uses them.

### JavaScript: React, Next.js and Node

| Module | What it does for you | Status |
|---|---|---|
| `tsc` | Checks TypeScript types. On Node, only when the project has `tsconfig.json`. | Required |
| `prettier` | Formats each file Claude edits and checks formatting before Claude finishes. | Required |
| `markdownlint` | Finds mistakes that change what a skill, agent or rule in `.claude/` says, when Claude edits it: step numbers that repeat or skip, table rows with missing cells or cut off from their table. | Recommended |
| `oxlint` | Finds code mistakes, bad patterns, accessibility problems and unsafe code (eval, raw HTML, `javascript:` links). Also stops files from getting too long. Works with TypeScript 7. | Linter (React, Node) |
| `knip` | Finds files, exports and packages nobody uses. | Recommended |
| `vitest` | Runs unit tests (Vitest): at the end of a turn only those the uncommitted changes affect, all of them before a push. | Recommended |

### Web: React and Next.js

| Module | What it does for you | Status |
|---|---|---|
| `eslint` | Like `oxlint`, with type-aware rules and, on Next.js, the folder rules. Needs TypeScript below 6.1. | Linter (Next.js) |
| `tailwind` | Keeps Tailwind classes in the same order everywhere. | Auto |
| `i18n` | For an app in several languages (next-intl or i18next): [eloqnt lint](https://cli.eloqnt.dev) fails when a language lacks a key or an argument, a message is broken, or (with next-intl) code uses a key no file has; with `eslint`, flags text written straight into JSX. Gives Claude a rule on messages, plurals and the page's language. | Auto |
| `playwright` | Runs browser tests (Playwright) and checks pages for accessibility problems before you push. | Recommended |
| `react-practices` | Gives Claude Vercel's guides for React and Next.js (and for the Electron window), Anthropic's frontend-design skill for how screens look, and the shadcn skill when the project uses shadcn/ui. On React and Next.js, calls to other services get time limits and safe retries, failures show an error you can act on, and a change clears old cached data. | Recommended |
| `page-speed` | Rules for fast pages, a browser tool to measure them, and a size limit for your code bundle (React). | Recommended |

### Next.js

| Module | What it does for you | Status |
|---|---|---|
| `next-docs` | Gives Claude the docs of your exact Next.js version, and a `next-debugger` agent for errors on the dev server. | Auto |

### Node

| Module | What it does for you | Status |
|---|---|---|
| `dependency-cruiser` | Checks the imports: units import each other only through their public entry, shared code never imports a unit, no cycles. Old violations are recorded when it is installed, so only new ones fail. Offered when the code has a folder of two or more units. | Recommended |
| `node-practices` | Gives Claude guides for backend code, modern JavaScript and tests. Calls to other services get time limits, and retries only inside a service's client. | Recommended |

### Python

| Module | What it does for you | Status |
|---|---|---|
| `basedpyright` | Checks Python types. | Required |
| `ruff` | Formats and lints Python. Also flags swallowed errors (`S110`, `BLE001`), which can turn older code red on update. | Linter |
| `file-size` | Stops Python files over 500 lines. | Required |
| `vulture` | Finds Python code nobody uses. | Recommended |
| `deptry` | Finds Python packages that are unused, missing, or used but not listed. | Recommended |
| `import-linter` | Checks the imports: the default contracts from the structure rule (shared never imports a unit, no cycles between units), plus the project's own, as written in `.importlinter` or `[tool.importlinter]` in `pyproject.toml`. Offered when the code has two or more units or packages. | Optional |
| `pytest` | Runs unit tests (pytest), with coverage and mocked HTTP: at the end of a turn only those the changed code affects (pytest-testmon), all of them before a push, in 4 processes (pytest-xdist). | Recommended |
| `python-practices` | Gives Claude guides for Python: patterns to avoid, code style, errors, project structure, retries and tests. Calls to other services get time limits, and retries only inside a service's client. | Recommended |

### Rust

| Module | What it does for you | Status |
|---|---|---|
| `rustfmt` | Formats each `.rs` file Claude edits with the project's `rustfmt.toml`, and checks formatting before Claude finishes. | Required |
| `clippy` | Compiles and lints the code, tests included. No warnings allowed. Cargo builds Claude runs use at most 4 jobs, so the computer stays usable. | Linter |
| `cargo-test` | Runs `cargo test` at the end of a turn that changed the code. | Recommended |
| `rust-practices` | Gives Claude Apollo's guide for Rust: ownership, errors, tests, speed. A skill for async code on Tokio is optional. The project's own conventions come first. | Recommended |

### Swift

For an iOS app or a Swift package. An app builds and tests on an iPhone simulator. In CI the checks run on a macOS runner, which GitHub bills by the minute in a private repository.

| Module | What it does for you | Status |
|---|---|---|
| `swift-build` | Builds the code at the end of a turn that changed it (`swift build`, or `xcodebuild` for an Xcode or XcodeGen project), with at most 4 compile jobs, so the computer stays usable. | Linter |
| `swift-test` | Runs the tests at the end of a turn that changed the code. | Recommended |
| `swift-format` | Formats each `.swift` file Claude edits and checks the changed ones, with your `.swift-format` file. | Only with `.swift-format` |
| `swift-practices` | Gives Claude Paul Hudson's guides for SwiftUI, concurrency and Swift Testing (SwiftData is optional), and rules for signing, secrets and the Xcode project. Your project's own conventions come first. | Recommended |

### Android

For an Android app in Kotlin.

| Module | What it does for you | Status |
|---|---|---|
| `android-build` | Compiles the code and its unit tests at the end of a turn that changed it, with at most 4 Gradle workers, so the computer stays usable. | Linter |
| `android-test` | Runs the unit tests at the end of a turn that changed the code. | Recommended |
| `ktlint` | Formats each Kotlin file Claude edits and checks the changed ones, with your `.editorconfig`. Needs `brew install ktlint`. | Recommended |
| `android-practices` | Gives Claude Google's guides for testing, edge-to-edge screens and Compose performance (Navigation 3 is optional), and rules for Gradle, signing and secrets. Your project's own conventions come first. | Recommended |
| `android-lint` | Runs Android Lint at the end of a turn that changed the code. | Optional |

### Electron

For a desktop app in `desktop/`, an npm workspace beside the root project. The harness writes its configs, scripts, checks and rules; the window is your own React UI in `desktop/src/renderer/`. The `core` module also gives Claude a structure rule for `desktop/` (main process, preload, window, shared code) and ignores its build output in git. Not for pnpm projects. The first `npm run app:dev` downloads the Electron binary (about 100 MB, needs network).

| Module | What it does for you | Status |
|---|---|---|
| `electron-app` | The build: electron-vite and electron-builder configs, scripts that start Electron (`app:dev`, `app:build`, `app:dist` from the root), a rule for the security settings, IPC and packaging, and the `electron` skill for driving the window. | Required |
| `electron-tsc` | Checks the types of the desktop app with `tsc -b`, the main process and the window each with its own settings. | Required |
| `electron-oxlint` | Runs oxlint on the desktop app, whatever the root's linter: React hooks, accessibility, unsafe code, no import cycles, a 400-line file limit, and a window that never imports Node or Electron. | Required |
| `electron-vitest` | Runs the desktop app's unit tests (Vitest), the main process in Node and the window in jsdom: at the end of a turn only those the uncommitted changes affect, all of them before a push. Brings a test that fails when the window's protection is turned off or its Content-Security-Policy allows other scripts. | Recommended |

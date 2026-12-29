# codebase-harness

<p align="center">
  <img src="assets/banner.svg" alt="codebase-harness: Claude checks its own work before it says done" width="100%">
</p>

<p>
  <a href="https://github.com/dvasyliev/claude-plugins/actions/workflows/ci.yml"><img src="https://github.com/dvasyliev/claude-plugins/actions/workflows/ci.yml/badge.svg" alt="CI" height="20"></a>
  <a href="CHANGELOG.md"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fdvasyliev%2Fclaude-plugins%2Fmain%2Fplugins%2Fcodebase-harness%2F.claude-plugin%2Fplugin.json&amp;query=%24.version&amp;label=version&amp;color=2F6B55" alt="Version" height="20"></a>
  <a href="https://claude.com/claude-code"><img src="https://img.shields.io/badge/Claude_Code-D97757?logo=claude&amp;logoColor=white" alt="Claude Code" height="20"></a>
  <a href="docs/modules.md#stacks"><img src="https://img.shields.io/badge/React-61DAFB?logo=react&amp;logoColor=black" alt="React" height="20"></a>
  <a href="docs/modules.md#stacks"><img src="https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&amp;logoColor=white" alt="Next.js" height="20"></a>
  <a href="docs/modules.md#stacks"><img src="https://img.shields.io/badge/Vite-646CFF?logo=vite&amp;logoColor=white" alt="Vite" height="20"></a>
  <a href="docs/modules.md#stacks"><img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&amp;logoColor=white" alt="TypeScript" height="20"></a>
  <a href="docs/modules.md#stacks"><img src="https://img.shields.io/badge/Node-5FA04E?logo=nodedotjs&amp;logoColor=white" alt="Node" height="20"></a>
  <a href="docs/modules.md#stacks"><img src="https://img.shields.io/badge/Electron-47848F?logo=electron&amp;logoColor=white" alt="Electron" height="20"></a>
  <a href="docs/modules.md#stacks"><img src="https://img.shields.io/badge/Python-3776AB?logo=python&amp;logoColor=white" alt="Python" height="20"></a>
  <a href="docs/modules.md#stacks"><img src="https://img.shields.io/badge/Rust-000000?logo=rust&amp;logoColor=white" alt="Rust" height="20"></a>
  <a href="docs/modules.md#stacks"><img src="https://img.shields.io/badge/Swift-F05138?logo=swift&amp;logoColor=white" alt="Swift" height="20"></a>
  <a href="docs/modules.md#stacks"><img src="https://img.shields.io/badge/Android-3DDC84?logo=android&amp;logoColor=white" alt="Android" height="20"></a>
  <a href="docs/modules.md#stacks"><img src="https://img.shields.io/badge/uv-DE5FE9?logo=uv&amp;logoColor=white" alt="uv" height="20"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-DFB317" alt="MIT license" height="20"></a>
</p>

<p>
  <a href="https://youtu.be/kzCszA_YlKs"><b>▶️ Watch the video</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="#how-it-works"><b>How it works</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="#use-cases"><b>Use cases</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="#install"><b>Install</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="docs/modules.md"><b>Modules</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="#contributing"><b>Contributing</b></a>
</p>

A Claude Code plugin that makes Claude check its own work. After every edit it formats and checks the file, and before Claude says "done" it runs the project's checks and sends Claude back to fix what fails.

It works with React, Next.js (at the root or in a folder), Node, Electron, Python, Rust, Swift (iOS apps and packages) and Android (Kotlin), and with projects that mix them.

> [!NOTE]
> Used **frontend-harness**? It is now codebase-harness: [how to move](docs/migration.md).

## What it does

| Without it | With it |
|---|---|
| ❌ Claude says "done", but the code has errors, bad formatting or failing tests. | ✅ Each edit is checked at once, and the project's checks run before "done". Claude fixes what fails. |
| ❌ You repeat the same rules in every chat. | ✅ The rules are written down once, for your stack, and Claude follows them. |
| ❌ Claude starts coding before it knows what you want. | ✅ A feature goes step by step: spec, plan, tests first, a check in the browser or app. |
| ❌ Claude changes a screen and never looks at it. | ✅ UI changes reach the main branch only with fresh screenshots. |
| ❌ Claude adds a new library for a job the project already has one for. | ✅ One library for each job, and Claude uses it. |
| ❌ A force push, a bad commit message or a leaked password slips through. | ✅ Risky commands are blocked, Claude cannot open your secret files, and every commit is checked. |
| ❌ Setting all this up by hand takes days. | ✅ One command sets it up, another updates it. |

What you get depends on the [modules](docs/modules.md) you pick.

## How it works

The harness has two parts:

- **In your project:** rules for Claude, tool configs, checks and git hooks, as plain files you can read and edit. Updates keep your edits.
- **In the plugin:** the Claude Code hooks, which run by themselves while Claude works. Everyone who works on the project with Claude needs the plugin installed.

| When | What the hooks do |
|---|---|
| A session starts | Tell Claude the project's state: packages, dev server, uncommitted files. Copy env files and packages into a new worktree. |
| Before a command or a file is opened | Block force pushes, skipped git hooks, commands that throw away uncommitted work, and access to `.env` files and signing keys. |
| After an edit | Format and lint the file. |
| Claude is about to finish | Run the checks on the changed code. If one fails, Claude goes back to fix it. |
| Before a merge or a push to the main branch | Ask for new screenshots when the UI changed (with the `ui-check` module). |

## Use cases

### 🆕 New project → Setup → Build

Create the app ([Next.js](https://nextjs.org/docs/app/getting-started/installation), [React with Vite](https://vite.dev/guide/#scaffolding-your-first-vite-project), Node, Python with [uv](https://docs.astral.sh/uv/), Rust with `cargo new`, or a Swift (iOS) or Android app from Xcode or Android Studio), make the first commit and run `/codebase-harness:setup`. New code follows the rules from the start.

### 🧹 Existing project → Setup → Audit

Run `/codebase-harness:setup`, then `/codebase-harness:audit` and pick what to fix. For a big project, audit a few modules at a time: `/codebase-harness:audit core`. Run it again until it finds only small things.

### 🌍 Private project → Open source

Run `/codebase-harness:open-source`. It looks for secrets and personal data in the history and files, adds a license, security policy and templates, then offers to push and make the repository public, asking before each step.

### 🍴 Someone else's project → Local mode

In your fork of a Rust, Swift or Android project, run `/codebase-harness:setup` and say that the project is not yours. The harness stays on your computer: git sees none of it, Claude follows the project's own style, and commits and pull requests hold only your feature. Other stacks do not have this yet.

## Install

You need [Claude Code](https://docs.claude.com/en/docs/claude-code/overview), [Node.js](https://nodejs.org), git and [jq](https://jqlang.org/download/). Without `jq` the hooks do nothing and give no warning; check with `jq --version`. Some stacks [need more](docs/modules.md#stacks).

In the project's folder:

```bash
claude plugin marketplace add dvasyliev/claude-plugins
claude plugin install codebase-harness@dvasyliev --scope local
```

Then run `/codebase-harness:setup` in Claude Code. It finds your stacks, asks which [modules](docs/modules.md) you want, adds the files, runs the checks and commits.

| Scope | Who gets the plugin |
|---|---|
| `--scope local` | Only you, in this project |
| `--scope project` | Everyone on the project |
| `--scope user` | You, in all your projects |

<details>
<summary>Several projects with one install</summary>

Install it once with `--scope user`, turn it off for all projects in `~/.claude/settings.json` and on in each project's `.claude/settings.json`:

```json
// ~/.claude/settings.json
{ "enabledPlugins": { "codebase-harness@dvasyliev": false } }

// <project>/.claude/settings.json
{ "enabledPlugins": { "codebase-harness@dvasyliev": true } }
```

</details>

## Commands

| Command | What it does |
|---|---|
| `/codebase-harness:setup` | Sets up the harness. Run it again to add or remove modules, or just ask: "add end-to-end tests". |
| `/codebase-harness:update` | Updates the plugin and the harness files, keeping your own edits, and offers to remove skills you have not used in 14 days. Then run `/reload-plugins`. |
| `/codebase-harness:feature` | Builds a feature step by step. Claude uses it on its own when you ask for one; say "quick" or "deep" for a shorter or longer spec. |
| `/codebase-harness:audit` | Checks older code against the rules and fixes what you pick. |
| `/codebase-harness:security-audit` | Runs the security checks on the whole project, its installed skills included, fixes what you pick, and offers a deep AI scan. |
| `/codebase-harness:libraries` | Picks one library for each job: forms, data, dates and so on. |
| `/codebase-harness:open-source` | Gets a project ready to go public. |
| `/codebase-harness:self-improve` | Finds where the harness let Claude down in this chat and fixes what you approve. |

To turn off one check, ask Claude: "turn off the dupes check". To remove the plugin: `claude plugin uninstall codebase-harness@dvasyliev --scope local` (use the scope you installed it with). The harness files stay in the project, but the Claude Code hooks stop.

<!-- COURSES:START -->
## My Educational Courses

I teach developers what I use in production: practical, project-based courses on AI coding tools, Agentic AI, Vibe Coding and modern full-stack technologies. Every course builds on projects I ship and workflows I test first. Students learn what holds up in real work, from new framework releases to AI coding tools.

👨‍🎓 Taught **235,000+ students** across Udemy and Coursera, with a **4.4+ average rating**.<br/>
📚 Created **25+ courses** across AI coding, frontend, full-stack and modern developer tools.

#### AI Coding Courses

<p>
  <a href="https://go.dvasyliev.com/harness-engineering"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/harness-engineering.png" width="150" alt="Claude Code Harness Engineering: Make AI Agents Reliable" title="Make AI agents check their own work"/></a>
  <a href="https://go.dvasyliev.com/evaluating-ai-code"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/evaluating-ai-code.png" width="150" alt="AI Code Review: Evaluate Python Code with Confidence" title="Review AI-written Python code"/></a>
  <a href="https://go.dvasyliev.com/cca-f"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/cca-f.png" width="150" alt="Claude Certified Architect CCAR-F Exam Prep: Real AI Project" title="Exam prep with a real project"/></a>
  <a href="https://go.dvasyliev.com/openclaw"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/openclaw.png" width="150" alt="OpenClaw for Developers: AI Coding Crash Course" title="Your own AI agent on a VPS"/></a>
  <a href="https://go.dvasyliev.com/claude-code"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/claude-code.png" width="150" alt="Claude Code Crash Course: AI Coding for Developers" title="AI agent for features, fixes and tests"/></a>
  <a href="https://go.dvasyliev.com/v0"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/v0.png" width="150" alt="Vibe Coding for Developers: v0 AI, Supabase, Vercel Deploy" title="Vibe coding with v0 and Supabase"/></a>
  <a href="https://go.dvasyliev.com/gh300"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/gh300.png" width="150" alt="GH-300: Github Copilot – Complete Exam Preparation Guide" title="Complete GH-300 exam preparation"/></a>
  <a href="https://go.dvasyliev.com/lovable"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/lovable.png" width="150" alt="Lovable AI: Complete Guide for Vibe Coding" title="Launch AI-powered apps with Lovable"/></a>
  <a href="https://go.dvasyliev.com/cursor"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/cursor.png" width="150" alt="Cursor AI for Beginners: AI Coding Crash Course" title="Cursor AI for vibe coding"/></a>
  <a href="https://go.dvasyliev.com/copilot"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/copilot.png" width="150" alt="GitHub Copilot for Beginners: AI Coding Crash Course" title="Step-by-step Copilot for developers"/></a>
</p>

#### Web Development Courses

<p>
  <a href="https://go.dvasyliev.com/nodejs"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/nodejs.png" width="150" alt="Node.js Crash Course: Build a REST API in a Weekend" title="REST API with Node.js in a weekend"/></a>
  <a href="https://go.dvasyliev.com/nextjs"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/nextjs.png" width="150" alt="Next.js Crash Course: Build a Full-Stack App in a Weekend" title="Full-stack Next.js in a weekend"/></a>
  <a href="https://go.dvasyliev.com/ai-chatbot"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/ai-chatbot.png" width="150" alt="React.js AI Chatbot built with ChatGPT, Gemini AI and DeepSeek" title="ChatGPT, Gemini and DeepSeek chatbot"/></a>
  <a href="https://go.dvasyliev.com/react"><img src="https://raw.githubusercontent.com/dvasyliev/dvasyliev/main/courses/react.png" width="150" alt="React Crash Course: From Zero to Hero" title="Build your first React app"/></a>
</p>

[See more courses →](https://www.dvasyliev.com/courses)
<!-- COURSES:END -->

## Contributing

Have a question, found a bug or have an idea? [Open an issue](https://github.com/dvasyliev/claude-plugins/issues). Pull requests are welcome. After you clone the repo, run `pnpm install` once to turn on the git checks. Commit rules: [CLAUDE.md](../../CLAUDE.md). How the plugin is built: [plugin's CLAUDE.md](CLAUDE.md). What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](../../LICENSE) © Dmytro Vasyliev

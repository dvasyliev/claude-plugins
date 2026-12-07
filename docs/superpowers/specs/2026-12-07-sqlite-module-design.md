# SQLite module: design

## Why

Projects on the harness start to keep their data in SQLite: a self-hosted Next.js app, a Node service or CLI, a Python app. Nothing in the harness tells the agent how to open a connection, write a transaction, migrate a schema or test against a real database, and agents get these wrong in the same ways (no `busy_timeout`, `BEGIN DEFERRED` writes, `async` inside a better-sqlite3 transaction, unclosed Python connections, SQL built from strings).

Research: `docs/superpowers/reports/SQLite для Python і Node/` and `docs/superpowers/reports/Готові рішення для драйверів SQLite/`.

## Decisions

- Exactly three drivers: `node:sqlite` and `better-sqlite3` on Node and Next.js, the stdlib `sqlite3` on Python. No other driver, ORM, query builder or migration tool is named anywhere in the module.
- Stacks: `node`, `nextjs`, `python`. Not `react` (code runs in the browser, where none of the three drivers works; a React app with a Python backend gets the module through `python`). Not `electron` for now: packaging a native driver needs its own work (`electron-builder.yml` excludes `node_modules/**`), a later spec.
- The Node driver is a `libraries` answer, asked only in projects that have the `sqlite` module. Python has one driver and no question.
- Skills: `jasnell/node-skills` → `node-sqlite` (13 installs, three audits passed, read in full), only when the driver is `node:sqlite`. No skill for `better-sqlite3` or Python: the candidates have 1 to 5 installs; their useful points go into the harness rules.
- SQL built from strings: ruff `S608` already covers Python. For JS, the module's own edit-time check, not `oxlint-plugin-sqlite-security`: the plugin does not name `node:sqlite`, oxlint JS plugins are alpha, Next.js lints with ESLint, and a module that edited another module's linter config would not stand alone.

## Design

### 1. Catalog entry

`modules.json`, after `python-practices`:

```json
"sqlite": {
  "description": "SQLite with node:sqlite or better-sqlite3 (Node, Next.js) or the stdlib sqlite3 (Python): rules for connections, transactions, migrations and tests, the node-sqlite skill, a check against SQL built from strings, and .gitignore lines for the database's side files.",
  "group": "shared",
  "category": "best-practices",
  "stacks": ["node", "nextjs", "python"],
  "detect": { "dependencies": ["better-sqlite3"] },
  "gitignore": ["*.db-wal", "*.db-shm", "*.db-journal"],
  "skills": [{ "repo": "jasnell/node-skills", "skill": "node-sqlite", "when": { "libraries": { "database-node": "node-sqlite" } } }],
  "by": { "python": { "audit": [".claude/rules/harness/sqlite-python.md"] }, "nextjs": { "audit": [".claude/rules/harness/sqlite-nextjs.md"] }, "js": { "audit": [".claude/rules/harness/sqlite-node.md", ".claude/skills/node-sqlite"], "scripts": { "sql:file": { ... } }, "fileChecks": [{ "name": "sql-strings", "script": "sql:file", "extensions": ["ts", "tsx", "mts", "js", "jsx", "mjs"], "blocking": true }] } }
}
```

Not `recommended`: most projects have no database. `detect` suggests it when `better-sqlite3` is already a dependency; `node:sqlite` is built in and cannot be detected from `package.json`, so setup offers the module in its group question like any other. `audit` sits in the `by` layers, so each stack's audit names only the rules that stack gets.

### 2. Files

| Path in the module | Rule written | Loads for |
|---|---|---|
| `js/.claude/rules/harness/sqlite-node.md` | Node rule | `**/*.{js,mjs,cjs,ts,mts,cts,tsx}` |
| `nextjs/.claude/rules/harness/sqlite-nextjs.md` | Next.js additions | the Next.js source folders |
| `python/.claude/rules/harness/sqlite-python.md` | Python rule | `**/*.py` |
| `js/.claude/checks/sql-strings.mjs` | the JS check | edit hook |

Distinct file names, so a project with a JS stack and `python` gets both rules.

### 3. Rules

Each rule holds only what no installed skill says (the convention for rules). Content, from the reports:

**`sqlite-node.md`**
- One connection factory per process; every open goes through it. Per-connection settings on every open: `journal_mode=WAL`, `synchronous=NORMAL`, `foreign_keys=ON`, a lock wait of 5000 ms.
- Writes start as `BEGIN IMMEDIATE`; transactions stay short and synchronous (no `await` inside).
- Values only as bound parameters; table and column names only from a fixed list. Each statement prepared once and reused. Query functions return typed rows (`db.prepare<[number], User>(...)` with better-sqlite3; a typed wrapper with `node:sqlite`), never `unknown`/`any` rows to callers.
- Errors: branch on the SQLite error code (`SQLITE_BUSY`, `SQLITE_CONSTRAINT`), never on the message.
- Migrations: numbered `.sql` files and `PRAGMA user_version`, each migration with its version bump in one transaction; a change `ALTER TABLE` cannot make is the table rebuild from sqlite.org, then `PRAGMA foreign_key_check`.
- New tables `STRICT`, keys `INTEGER PRIMARY KEY` without `AUTOINCREMENT`, one date format per project.
- Backups through the driver's backup API or `VACUUM INTO`, never a copy of the open file. The database file never on NFS/SMB.
- Tests: a fresh `:memory:` database (or a temp file) per test with the real migrations; after them `foreign_key_check` is empty and `integrity_check` is `ok`; the SQLite version is at least the project's minimum. Test files that open a database start with `// @vitest-environment node`.
- **With `node:sqlite`:** `engines.node >= 24.15` and `@types/node` of the same major; `timeout: 5000` in the constructor (its default is 0); no `transaction()` helper, so one wrapper: `BEGIN IMMEDIATE`, the function, `COMMIT`, `ROLLBACK` in `catch` when `db.isTransaction`. Integers past 2^53 with `readBigInts`. Pointer to the `node-sqlite` skill for binding and the tag store.
- **With `better-sqlite3`:** `^13.2` and `@types/better-sqlite3`; settings through `db.pragma()`; writes through `db.transaction(fn).immediate(...)`, never an `async` function, never mixed with hand-written `BEGIN`; `db.inTransaction` when an error is caught inside one; `safeIntegers()` past 2^53; close on `exit` and signals. Never the old `sqlite3` package.
- With `context7`: API questions go to Context7 (`/wiselibs/better-sqlite3`, `/websites/nodejs_latest-v24_x_api`).

**`sqlite-nextjs.md`**
- The database is opened only in server code (`server-only`), in the Node.js runtime, never at build time; one connection kept on `globalThis` in development.
- Migrations run before `next start`, not inside a request.
- A file database needs one server instance and a persistent disk; it does not work on serverless hosting.
- With `better-sqlite3` and `output: "standalone"`: the build must contain the driver's prebuilt binary for the server's platform.

**`sqlite-python.md`**
- Open with `sqlite3.connect(path, autocommit=True, timeout=5.0)`, set the same four settings, then `con.autocommit = False`.
- Close with `contextlib.closing`; `with con:` only commits or rolls back. `commit()` before closing: with `autocommit=False` close rolls back.
- Read-then-write work starts with `BEGIN IMMEDIATE` on an `autocommit=True` connection.
- Parameters as `?` with a tuple or `:name` with a dict; a fixed-list table name keeps `# noqa: S608` with the reason.
- Query functions return typed values (dataclass, NamedTuple, TypedDict), not `Row` or `Any` (basedpyright `reportAny`).
- One connection per thread or one writer thread; `check_same_thread=False` only with writes serialized. FastAPI endpoints that use the database are plain `def`.
- Dates: UTC ISO text or Unix seconds, adapters registered once at start.
- Backups with `Connection.backup`.
- Tests: pytest `filterwarnings = ["error::ResourceWarning"]`; a fixture that yields a connection and closes it; migrations from zero, then `integrity_check`, `foreign_key_check`, `user_version`; `sqlite3.sqlite_version_info` at least the minimum.
- With `context7`: `/websites/python_library`.

The engine part (WAL, transactions, migrations, backups) is in both rules, since a project may have only one of them.

### 4. Libraries section

`sections.json` gets `database-node`:

```json
{
  "id": "database-node",
  "title": "SQLite driver",
  "stacks": ["node", "nextjs"],
  "modules": ["sqlite"],
  "platform": "...",
  "options": [
    { "id": "node-sqlite", "name": "node:sqlite", "packages": [], "when": "Built into Node 24.15+: no package to install or build." },
    { "id": "better-sqlite3", "name": "better-sqlite3", "packages": ["better-sqlite3"], "when": "A transaction helper and the widest use, as a package with prebuilt native binaries." }
  ]
}
```

`modules` is new: a section with it is asked about and written only when one of those modules is installed. Changes:

- `tasks/lib/libraries.mjs`: `sectionsOf` also filters by the installed modules.
- The `setup`, `libraries` and `audit` skills, which read `sections.json` themselves, apply the same filter.
- The `$comment` of `sections.json` and the plugin's `CLAUDE.md` say what `modules` does.

### 5. The JS check

`.claude/checks/sql-strings.mjs <file>`: fails when a call to `.prepare(`, `.exec(`, `.run(`, `.get(`, `.all(` or `.iterate(` takes SQL (a literal starting with a SQL keyword, so `map.get(`key-${id}`)` passes) as a template literal with `${` or a string joined with `+`. A call that must do it (a name from a fixed list, a `PRAGMA` value) carries `// sql-strings-ok: <reason>` on its line or the line before. Plain Node, no dependency; runs only on edited files.

## Docs

- README of the plugin: the module in the modules list.
- `docs/modules.md`: the module's entry.
- Root `CLAUDE.md` of the repo: nothing.

## Verification

1. `HARNESS_NO_INSTALL=1 node tasks/apply.mjs` on scratch projects:
   - `node` with `sqlite`: `sqlite-node.md`, the check, the `.gitignore` block, the `database-node` answer, the skill only with `node-sqlite`.
   - `nextjs`: also `sqlite-nextjs.md`.
   - `python`: only `sqlite-python.md` and `.gitignore`; no `database-node`.
   - `react`: the module is not offered and not applied.
   - `node` without `sqlite`: no `database-node` section in the libraries rule.
   - Removing the module takes its files, script and `.gitignore` lines back.
2. The check: a file with `` db.prepare(`... ${x}`) `` fails, one with `?` passes, one with the marker passes.
3. The rules' code facts checked against the drivers on Node 24.18.1 and Python 3.13: default `timeout` and `foreign_keys` in `node:sqlite`, `db.pragma('integrity_check', { simple: true })` in better-sqlite3 13.2, `close()` rolling back with `autocommit=False`.
4. `claude plugin validate` and the plugin's pre-commit hook (it audits the new skill on skills.sh).

## Later

- Electron: the driver inside the packaged app.
- `oxlint-plugin-sqlite-security`, if it gains `node:sqlite` support and oxlint JS plugins leave alpha.

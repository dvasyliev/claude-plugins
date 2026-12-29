---
paths:
  - "**/*.{js,mjs,cjs,ts,mts,cts,tsx}"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# SQLite

The project keeps its data in SQLite through one driver: `node:sqlite` or `better-sqlite3`, the one `.claude/rules/harness/libraries.md` names (with no such rule, the one `package.json` and the code already use). Never a second driver, and never the old `sqlite3` package. The parts below marked with a driver apply only to it.

## Connections

- One module opens the database: a factory that every open goes through, one connection per process for the app (plus one per worker thread that needs it). No other file calls the driver's constructor.
- The factory sets these on every connection, since SQLite keeps none of them but `journal_mode` in the file:
  - `PRAGMA journal_mode = WAL` (readers and one writer at the same time);
  - `PRAGMA synchronous = NORMAL` (safe with WAL, much faster than `FULL`);
  - `PRAGMA foreign_keys = ON`;
  - a lock wait of 5000 ms, so a second writer waits instead of failing at once with `SQLITE_BUSY`.
- The path comes from configuration (an env variable with a default under a data folder), never a path relative to the current folder. The database file, and its `-wal` and `-shm` files, stay out of git.
- The connection closes when the process ends (`exit` and the `SIGINT` / `SIGTERM` handlers); a script or a test closes its own.
- The database file sits on a local disk, never on a network share (NFS, SMB): SQLite's locks do not work there.

## Queries

- Values go in only as bound parameters (`?` or `:name`). A table or column name that varies comes from a fixed list in the code, never from input. The `sql-strings` check fails a database call whose SQL is a template literal with `${...}` or a string joined with `+`; a call that must build its SQL (a name from a fixed list, a `PRAGMA` value, which cannot be bound) carries `// sql-strings-ok: <reason>` on its line or the line before.
- A statement is prepared once and reused (a module-level constant, or a map of statements built when the connection opens), not prepared again on every call inside a loop.
- Query functions return typed rows (an interface per row shape) to their callers, never `unknown` or `any` rows; a column the code reads is listed in the `SELECT`, never `SELECT *`.
- An error is told apart by its SQLite code, never by its message: `SQLITE_CONSTRAINT_UNIQUE` turns into the app's "already exists" error, `SQLITE_BUSY` into a retry or a "try again" error.

## Transactions

- Every write of more than one statement, and every read that decides a write, runs in one transaction.
- A transaction that writes starts with `BEGIN IMMEDIATE`, which takes the write lock at the start. A plain `BEGIN` takes it at the first write and can fail with `SQLITE_BUSY` in the middle, where the lock wait does not help.
- A transaction is short and synchronous: no `await`, network call or timer inside it. Read what it needs from outside first, then open it.

## Schema and migrations

- The schema lives in numbered `.sql` files (`001-create-users.sql`, `002-add-orders.sql`), applied in order at start, before the app serves anything. `PRAGMA user_version` holds the number of the last one applied.
- Each migration and its `PRAGMA user_version = N` run in one transaction, so a failed one leaves the database as it was. A migration that is applied is never edited; a fix is a new one.
- The code that runs the migrations, never a `.sql` file, controls the foreign keys and the transaction. SQLite ignores `PRAGMA foreign_keys` inside a transaction, and with the keys on, dropping a table deletes its `ON DELETE CASCADE` child rows. For each migration, in this order:
  1. `PRAGMA foreign_keys = OFF`, then `BEGIN IMMEDIATE`.
  2. The `.sql` file, then `PRAGMA user_version = N`.
  3. `PRAGMA foreign_key_check`: any row is an error.
  4. `COMMIT`, or `ROLLBACK` on any error; then `PRAGMA foreign_keys = ON` either way.
- A change `ALTER TABLE` cannot make (a column's type or constraint) is the table rebuild from sqlite.org's "Making Other Kinds Of Table Schema Changes": a new table, copy, drop, rename. The `.sql` file holds only these; the foreign keys are off as above.
- New tables are `STRICT`. A key is `INTEGER PRIMARY KEY`, without `AUTOINCREMENT` unless an id must never be reused. Each foreign key column has an index.
- Dates use one format across the project: ISO 8601 UTC text or Unix seconds as an integer.

## Backups

- A backup is made from a live database with the driver's backup function or `VACUUM INTO '<path>'`, never by copying the file while the app runs (the copy misses what is still in the `-wal` file).

## Tests

- Each test gets a fresh database, `:memory:` or a file in a temp folder, built by the real migrations from zero, through the same factory as the app. Tests do not share one database or depend on each other's rows.
- A test of the migrations runs them all, then checks `PRAGMA foreign_key_check` returns no rows, `PRAGMA integrity_check` returns `ok`, and `user_version` is the last migration's number.
- A test checks `select sqlite_version()` is at least the version the project needs (the oldest it supports, when it uses a newer feature such as `STRICT` from 3.37).
- With vitest and a browser-like test environment (jsdom), a test file that opens a database starts with `// @vitest-environment node`.

## With `node:sqlite`

- `package.json` has `"engines": { "node": ">=24.15" }` and `@types/node` of the same major version.
- Open with `new DatabaseSync(path, { timeout: 5000 })`: its lock wait is 0 by default. Foreign keys are on by default; set them anyway, so the factory reads the same for both drivers.
- It has no transaction helper. One function in the factory's module wraps every write transaction: `exec("BEGIN IMMEDIATE")`, run the callback, `exec("COMMIT")`; in `catch`, `exec("ROLLBACK")` when `db.isTransaction` is still true (SQLite may have rolled back already), then rethrow. The callback is never `async`.
- An error has `code` `ERR_SQLITE_ERROR`; the SQLite code is the number in `errcode` (`errcode & 0xff` is the primary code: 5 busy, 19 constraint), its name in `errstr`.
- Integers past 2^53 (ids from another system, money in minor units at scale) are read with `readBigInts` on the statement or connection.
- Backups use `backup(db, path)` from `node:sqlite`.
- The `node-sqlite` skill covers the API: binding, statement options, the tag store, sessions.

## With `better-sqlite3`

- `better-sqlite3` `^13.2` in `dependencies` and `@types/better-sqlite3` in `devDependencies`.
- Settings go through `db.pragma("journal_mode = WAL")`; one value is read with `db.pragma("user_version", { simple: true })`. Its lock wait (`timeout`) is 5000 ms by default.
- Write transactions go through `db.transaction(fn)` called as `.immediate(...)`. The function is never `async` (the transaction commits when it returns, before an awaited step runs), and a hand-written `BEGIN` / `COMMIT` is never mixed with it. A call inside another transaction function becomes a savepoint.
- When an error is caught inside a transaction function, `db.inTransaction` says whether SQLite has already rolled back.
- Typed statements: `db.prepare<[number], UserRow>("SELECT id, email FROM users WHERE id = ?")`.
- An error is a `Database.SqliteError` whose `code` is the name (`SQLITE_CONSTRAINT_UNIQUE`).
- Integers past 2^53 are read with `stmt.safeIntegers()`.
- Backups use `await db.backup(path)`.

## Docs

- With the `context7` module: questions about the driver's API go to Context7 (`/wiselibs/better-sqlite3`, or `/websites/nodejs_latest-v24_x_api` for `node:sqlite`) before writing code from memory.

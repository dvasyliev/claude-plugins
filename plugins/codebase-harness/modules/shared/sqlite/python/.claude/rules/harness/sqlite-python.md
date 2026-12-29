---
paths:
  - "**/*.py"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# SQLite

The project keeps its data in SQLite through the standard library's `sqlite3` module (Python 3.12 or newer, for `autocommit`). No other SQLite driver.

## Connections

- One function opens the database, and every open goes through it. No other file calls `sqlite3.connect`.
- It opens with `sqlite3.connect(path, autocommit=True, timeout=5.0)` (a lock wait of 5 seconds, so a second writer waits instead of failing at once with "database is locked"), sets these on the connection, then sets `con.autocommit = False`, unless the caller asks it to leave `autocommit=True` (a parameter; for migrations and `BEGIN IMMEDIATE`, below):
  - `PRAGMA journal_mode = WAL` (readers and one writer at the same time);
  - `PRAGMA synchronous = NORMAL` (safe with WAL, much faster than `FULL`);
  - `PRAGMA foreign_keys = ON` (off by default, and ignored inside a transaction, hence `autocommit=True` while setting it).
- The path comes from configuration (an env variable with a default under a data folder), never a path relative to the current folder. The database file, and its `-wal` and `-shm` files, stay out of git.
- A connection is closed by the code that opened it: `with contextlib.closing(open_db()) as con:`. A plain `with con:` only commits or rolls back; it never closes.
- With `autocommit=False`, `close()` rolls back what is not committed: `con.commit()` (or `with con:`) before closing.
- One connection per thread, or one thread that does every write. `check_same_thread=False` only when the writes are serialized by a lock or that one thread.
- In FastAPI, an endpoint that uses the database is a plain `def`, not `async def`: `sqlite3` blocks, and FastAPI runs a plain `def` in a thread pool.
- The database file sits on a local disk, never on a network share (NFS, SMB): SQLite's locks do not work there.

## Queries

- Values go in only as parameters: `?` with a tuple or `:name` with a dict, never an f-string, `%` or `+` (ruff `S608` flags them). A table or column name that varies comes from a fixed list in the code, and that line keeps `# noqa: S608` with the reason.
- Query functions return typed values (a dataclass, `NamedTuple` or `TypedDict` per row shape), never `sqlite3.Row`, a bare tuple or `Any` to their callers. A column the code reads is listed in the `SELECT`, never `SELECT *`.
- An error is told apart by its class and its SQLite code, never by its message: `sqlite3.IntegrityError` with `e.sqlite_errorname == "SQLITE_CONSTRAINT_UNIQUE"` turns into the app's "already exists" error, `sqlite3.OperationalError` with `SQLITE_BUSY` into a retry or a "try again" error.

## Transactions

- Every write of more than one statement, and every read that decides a write, runs in one transaction.
- `autocommit=False` begins with `BEGIN DEFERRED`, which takes the write lock at the first write and can fail with `SQLITE_BUSY` in the middle. Work that reads and then writes runs on an `autocommit=True` connection that issues `BEGIN IMMEDIATE` itself, then `COMMIT`, with `ROLLBACK` on an exception (one helper does it, as a context manager).
- A transaction is short: no network call, sleep or wait for input inside it.

## Schema and migrations

- The schema lives in numbered `.sql` files (`001_create_users.sql`, `002_add_orders.sql`), applied in order at start, before the app serves anything. `PRAGMA user_version` holds the number of the last one applied.
- Each migration and its `PRAGMA user_version = N` run in one transaction, so a failed one leaves the database as it was. A migration that is applied is never edited; a fix is a new one.
- The code that runs the migrations, never a `.sql` file, controls the foreign keys and the transaction, on an `autocommit=True` connection. SQLite ignores `PRAGMA foreign_keys` inside a transaction, and with the keys on, dropping a table deletes its `ON DELETE CASCADE` child rows. For each migration, in this order:
  1. `PRAGMA foreign_keys = OFF`, then `BEGIN IMMEDIATE`.
  2. `con.executescript(sql)`, then `PRAGMA user_version = N`.
  3. `PRAGMA foreign_key_check`: any row is an error.
  4. `COMMIT`, or `ROLLBACK` on any exception; then `PRAGMA foreign_keys = ON` either way.
- A change `ALTER TABLE` cannot make (a column's type or constraint) is the table rebuild from sqlite.org's "Making Other Kinds Of Table Schema Changes": a new table, copy, drop, rename. The `.sql` file holds only these; the foreign keys are off as above.
- New tables are `STRICT`. A key is `INTEGER PRIMARY KEY`, without `AUTOINCREMENT` unless an id must never be reused. Each foreign key column has an index.
- Dates use one format across the project: ISO 8601 UTC text or Unix seconds as an integer, converted in the query functions (the default date adapters are deprecated since Python 3.12).

## Backups

- A backup is made from a live database with `con.backup(target)` or `VACUUM INTO '<path>'`, never by copying the file while the app runs (the copy misses what is still in the `-wal` file).

## Tests

- pytest settings have `filterwarnings = ["error::ResourceWarning"]`, so a connection left open fails the test.
- A fixture yields a fresh database, `:memory:` or a file in `tmp_path`, built by the real migrations from zero through the same open function as the app, and closes it after the test. Tests do not share one database or depend on each other's rows.
- A test of the migrations runs them all, then checks `PRAGMA foreign_key_check` returns no rows, `PRAGMA integrity_check` returns `ok`, and `user_version` is the last migration's number.
- A test checks `sqlite3.sqlite_version_info` is at least the version the project needs (`STRICT` needs 3.37).

## Docs

- With the `context7` module: questions about `sqlite3` go to Context7 (`/websites/python_library`) before writing code from memory.

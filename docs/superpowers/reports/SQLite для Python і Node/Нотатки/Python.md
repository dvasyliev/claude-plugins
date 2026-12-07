# SQLite у Python (станом на грудень 2026)

Дата збору: 2026-12-07. Цифри PyPI/GitHub взято живими запитами в день збору (pypistats API, pypi.org JSON, api.github.com). Скорочення: PS = pypistats.org, PJ = pypi.org/pypi/<пакет>/json, GH = api.github.com/repos/<repo>.

## 1. Стан stdlib `sqlite3` (3.12 – 3.15): зміни і пастки

### Takeaway
`autocommit` (3.12) досі за замовчуванням `LEGACY_TRANSACTION_CONTROL`, а документація радить `autocommit=False` (PEP 249). З 3.12 застарілі дефолтні адаптери/конвертери дат; у 3.14 іменовані плейсхолдери з послідовністю стали помилкою. Python 3.15 вийшов 2026-10-09; для sqlite3 у ньому лише дрібні зміни.

### Cited Findings
- `autocommit`: `False` = поведінка за PEP 249 (транзакція завжди відкрита, закривається `commit()`/`rollback()`) і «це рекомендоване значення»; `True` = автокоміт SQLite (`commit()`/`rollback()` нічого не роблять); `LEGACY_TRANSACTION_CONTROL` = поведінка до 3.12 і «наразі значення за замовчуванням». Документація: «default will change to `False` in a future Python release». Додано в 3.12. При `autocommit=False` `close()` неявно відкочує незакомічене. — [docs.python.org sqlite3](https://docs.python.org/3/library/sqlite3.html), [What's New 3.12](https://docs.python.org/3.12/whatsnew/3.12.html)
- `isolation_level` («DEFERRED» за замовчуванням, `""` — псевдонім, `"IMMEDIATE"`, `"EXCLUSIVE"`, `None`) «не діє, якщо `autocommit` не `LEGACY_TRANSACTION_CONTROL`»; документація радить користуватись `autocommit`. — [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- Legacy-режим: драйвер відкриває `BEGIN` лише перед DML, не перед SELECT і DDL. SQLAlchemy 2.1 каже, що легасі-режим «перестане бути дефолтним у майбутній версії Python (3.16 на момент написання сторінки)», і радить `connect_args={"autocommit": False}` для 3.12+. SAVEPOINT у легасі-режимі не приєднується до зовнішньої транзакції, якщо йде перед BEGIN. — [SQLAlchemy 2.1 SQLite dialect](https://docs.sqlalchemy.org/en/21/dialects/sqlite.html)
- Контекстний менеджер `with conn:`: коміт при успішному виході, rollback при винятку або невдалому коміті; він «ні неявно не відкриває транзакцію на вході, ні не закриває з'єднання». Для закриття — `contextlib.closing()`. — [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- 3.13: `ResourceWarning`, якщо `Connection` не закрито явно (gh-105539); `iterdump(filter=...)`. — [What's New 3.13](https://docs.python.org/3.13/whatsnew/3.13.html), [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- 3.12: `DeprecationWarning` при іменованих плейсхолдерах + параметри-послідовність; з 3.14 це `ProgrammingError` (також в `executemany`). Числові плейсхолдери PEP 249 не підтримуються, трактуються як іменовані. — [What's New 3.12](https://docs.python.org/3.12/whatsnew/3.12.html), [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- 3.12: дефолтні адаптери/конвертери для `date`/`datetime` застарілі (gh-90016); конвертер «timestamp» ігнорує UTC-зсув і повертає naive `datetime`. Рекомендація: рецепти адаптерів/конвертерів зі сторінки docs або свій код. — [What's New 3.12](https://docs.python.org/3.12/whatsnew/3.12.html), [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- 3.14 (випущено 2025-10-07): видалено застарілі `version` і `version_info`. — [What's New 3.14](https://docs.python.org/3.14/whatsnew/3.14.html), [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- 3.15 (випущено 2026-10-09; наразі 3.15.2/3.15.3): усі параметри `connect()`, крім `database`, лише keyword; додано `SQLITE_KEYWORDS`; `del row_factory`/`del text_factory` заборонено; від'ємний `fetchmany()` size / `arraysize` дає `ValueError`; у CLI `sqlite3` автодоповнення (SQL-ключові слова, таблиці, колонки) і кольорові повідомлення. — [What's New 3.15](https://docs.python.org/3.15/whatsnew/3.15.html), [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- `check_same_thread=True` (дефолт) кидає `ProgrammingError` при використанні з іншого потоку; при `False` записи користувач має серіалізувати сам. `threadsafety` динамічний з 3.11: 0/1/3 за режимом SQLite (single-thread / multi-thread / serialized). — [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- `getconfig()`/`setconfig()` (3.12) з `SQLITE_DBCONFIG_DEFENSIVE`, `..._TRUSTED_SCHEMA`, `..._ENABLE_LOAD_EXTENSION`, `..._WRITABLE_SCHEMA` (наявність залежить від версії SQLite). — [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- `enable_load_extension()`: модуль за замовчуванням зібраний без підтримки завантажуваних розширень (потрібен `--enable-loadable-sqlite-extensions`); параметр `entrypoint` з 3.12; події аудиту `sqlite3.enable_load_extension`/`sqlite3.load_extension`. — [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- `blobopen()` (3.11): не працює для WITHOUT ROWID, розмір блоба не змінити (треба `zeroblob`), вихід за межі дає `ValueError`. `setlimit()`/`getlimit()` (3.11): спроба перевищити жорсткий ліміт мовчки обрізається. `backup()` з 3.7. — [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- 3.12: з'явився CLI `python -m sqlite3`. — [What's New 3.12](https://docs.python.org/3.12/whatsnew/3.12.html)
- Версія SQLite у python.org-інсталяторах: Django wiki (застаріла сторінка, ~3,7 року) вказує 3.14 → SQLite 3.50.4, 3.12/3.13 → 3.45.3; Homebrew Python 3.14.6 → 3.53.4 (власна збірка Homebrew). — [Django wiki](https://code.djangoproject.com/wiki/SupportedDatabaseVersions), за пошуковим зведенням; вторинне
- `sqlite3.sqlite_version` показує версію бібліотеки, що реально завантажена. — [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)

### Inferences
- Для нових проєктів на Python 3.12+ безпечніше явно ставити `autocommit=False` (або `True` з ручним `BEGIN`) замість дефолтного legacy; це та сама рекомендація, що в офіційних docs і SQLAlchemy.
- Правило для Claude: завжди закривати з'єднання (`contextlib.closing` або власний фабричний контекст), бо `with conn:` не закриває, а з 3.13 незакрите дає `ResourceWarning` (у pytest з `-W error` це зламає тести).
- Не покладатися на дефолтні конвертери дат; або зберігати ISO-рядки/UTC-ціле самому, або реєструвати власні.
- Версію SQLite у проєкті не можна припускати: вона залежить від збірки Python (uv/python-build-standalone, системний, Homebrew); бажана перевірка `sqlite3.sqlite_version` у checks.

### Gaps
- Не знайдено первинного джерела з точною версією SQLite у python-build-standalone (uv) і в поточних python.org-інсталяторах 3.14.x/3.15.x.
- Не перевірено кінець сторінки docs (останні ~9 тис. символів) і розділ «Removed»/«Porting» у What's New 3.13–3.15: можливі додаткові дрібні зміни sqlite3.
- Не знайдено, чи оголошено в 3.15/3.16 конкретну дату зміни дефолту `autocommit` (SQLAlchemy говорить про 3.16, docs Python — лише «future release»).
- Детальні нюанси `executemany` і `Row` не перевіряв окремо (нових змін у джерелах не згадано).

## 2. Налаштування з'єднання (PRAGMA)

### Takeaway
Стандартний набір (вторинні джерела сходяться): `journal_mode=WAL`, `synchronous=NORMAL`, `busy_timeout` ~5000 мс, `foreign_keys=ON` на кожному з'єднанні; записувальні транзакції починати `BEGIN IMMEDIATE`.

### Cited Findings
- `foreign_keys=ON` треба виконувати на кожному з'єднанні перед використанням, навіть перед `create_all()`; SQLAlchemy робить це через подію `connect`, на час PRAGMA ставлячи `autocommit=True`. — [SQLAlchemy 2.1 SQLite](https://docs.sqlalchemy.org/en/21/dialects/sqlite.html)
- Зведення вторинних джерел: WAL + `synchronous=NORMAL` + `busy_timeout=5000` + `foreign_keys=ON` на кожному з'єднанні; NORMAL у WAL може втратити останні транзакції при падінні ОС/живлення, але не пошкодить БД; `BEGIN IMMEDIATE` для транзакцій із записом, бо відкладена транзакція при апгрейді до запису може отримати негайний SQLITE_BUSY без очікування `busy_timeout`; довга читацька транзакція у WAL блокує checkpoint і файл WAL росте. Бенчмарк (одне вторинне джерело): ~442 вставок/с WAL+FULL проти ~33 135 WAL+NORMAL. — зведення пошуку за [tenthousandmeters](https://tenthousandmeters.com/blog/sqlite-concurrent-writes-and-database-is-locked-errors/), [thecodebuzz](https://thecodebuzz.com/sqlite-best-practices-production/), [derar.dev](https://www.derar.dev/blog/sqlite-in-production-litestream-wal-2026); вторинне, цифри бенчмарку з одного джерела
- Приклад зі зведення: `sqlite3.connect(path, isolation_level=None)` + ручний `BEGIN IMMEDIATE`/`COMMIT`; тобто легасі-контроль вимикають, щоб власний BEGIN працював. — те саме зведення; вторинне
- SQLAlchemy 2.1/SQLite: STRICT таблиці — `sqlite_strict=True` (з 2.0.37), `sqlite_with_rowid=False`; AUTOINCREMENT вимагає точного типу `INTEGER`; `JSONB` потребує SQLite 3.45.0+. — [SQLAlchemy 2.1 SQLite](https://docs.sqlalchemy.org/en/21/dialects/sqlite.html)
- SQLite 3.53.0 (2026-04-09) додав `ALTER COLUMN ... SET NOT NULL / DROP NOT NULL`; 3.53.0 також виправив баг корупції при WAL-reset (також виправлено у 3.51.3, 2026-03-13). — [sqlite.org changes](https://www.sqlite.org/changes.html), [lang_altertable](https://www.sqlite.org/lang_altertable.html)
- Litestream v0.5.x (v0.5.0 жовтень 2025, теги принаймні до v0.5.17) працює окремим процесом поруч із застосунком і реплікує WAL в S3-сумісне сховище; застосунку Python потрібен лише WAL-режим. Для Python окремої бібліотеки не знайдено; `litestream replicate -exec` запускає застосунок. — [litestream.io](https://litestream.io/), [Willison про v0.5.0](https://simonwillison.net/2025/Oct/3/litestream/) (вторинне), за пошуковим зведенням

### Inferences
- Рекомендований мінімум для harness: функція-фабрика з'єднання, що виконує `journal_mode=WAL`, `synchronous=NORMAL`, `busy_timeout`, `foreign_keys=ON` (і опційно `trusted_schema=OFF`, див. п. 7); `journal_mode=WAL` постійний у файлі БД, а решта PRAGMA — на кожне з'єднання.
- STRICT-таблиці варто радити для нових схем (це Python-незалежна порада; для типобезпеки), але потребують SQLite 3.37+ — з огляду на версії вище це безпечно.
- Для `synchronous` дати вибір: NORMAL як дефолт, FULL якщо потрібна довговічність кожного коміту.

### Gaps
- Не отримано первинних сторінок sqlite.org `pragma.html`/`wal.html` (лише вторинні зведення і changes); твердження про NORMAL у WAL з вторинних джерел.
- Дата введення STRICT (3.37.0, 2021-11) — зі знань автора, не підтверджено у цьому прогоні.
- `busy_timeout` у `sqlite3.connect(timeout=...)`: за замовчуванням 5 с у Python — зі знань автора, у цьому прогоні не перевірено.

## 3. Бібліотеки: коли яку обирати

### Takeaway
SQLAlchemy 2.x — найпопулярніший і найтипізованіший вибір для серверів/веб-застосунків; для маленького CLI достатньо stdlib `sqlite3` з тонким обгорткою; для async — SQLAlchemy+aiosqlite або чистий aiosqlite. aiosqlite має підозрілу паузу релізів (остання 0.22.1, 2025-12-23).

### Cited Findings
Таблиця (PS/PJ/GH на 2026-12-07; завантаження за останні 30 днів; зірки):

| Пакет | Остання версія (дата) | Завантажень/міс | Зірки | Останній push | Python |
|---|---|---|---|---|---|
| SQLAlchemy | 2.1.10 (2026-12-04) | 436,3 млн | 12 337 | 2026-12-06 | >=3.11 |
| Alembic | 1.20.1 (2026-10-22) | 240,1 млн | 4 498 | 2026-12-02 | >=3.10 |
| aiosqlite | 0.22.1 (2025-12-23) | 83,2 млн | 1 585 | 2026-03-01 | >=3.9 |
| peewee | 4.5.3 (2026-10-07) | 39,9 млн | 12 015 | 2026-12-06 | >=3.8 |
| SQLModel | 0.0.50 (2026-11-13) | 28,5 млн | 18 825 | 2026-12-05 | >=3.11 |
| sqlfluff | 4.6.0 (2026-12-03) | 11,1 млн | 10 048 | 2026-12-07 | >=3.10 |
| apsw | 3.54.1.0 (2026-10-19) | 2,5 млн | 960 | 2026-12-07 | >=3.11 |
| yoyo-migrations | 9.0.0 (2024-08-10) | 1,3 млн | н/д (репо не знайдено за моєю адресою) | н/д | н/д |
| sqlite-utils | 4.2.2 (2026-11-29) | 1,2 млн | 2 335 | 2026-12-04 | >=3.10 |
| pony | 0.7.20 (2026-08-09) | 0,93 млн | 3 816 | 2026-08-10 | <3.15, >=3.10 |
| sqlean.py | 3.54.1.0 (2026-11-26) | 0,53 млн | 147 | 2026-11-29 | >=3.10 |

Джерела: [pypistats](https://pypistats.org/), [PyPI JSON API](https://pypi.org/), [GitHub API](https://api.github.com/). Завантаження містять CI і транзитивні залежності (aiosqlite і Alembic часто тягнуться іншими пакетами).

- SQLAlchemy 2.1 SQLite: file-БД за замовчуванням `QueuePool` (з 2.0, раніше `NullPool`), `check_same_thread=False` ставиться автоматично; `:memory:` → `SingletonThreadPool`; `mode=memory` у URL у 2.1 застаріло щодо однозʼєднаного пулу (задавайте `poolclass` явно); у free-threaded Python `QueuePool` може давати «database is locked» (обхід: `cached_statements=0` або `NullPool`); дати зберігаються як ISO-рядки; 2.1 додав `JSONB` і ланцюжок `ON CONFLICT`. — [SQLAlchemy 2.1 SQLite](https://docs.sqlalchemy.org/en/21/dialects/sqlite.html)
- aiosqlite: один потік на з'єднання із чергою запитів; Connection і Cursor — async-проксі до stdlib; Python 3.8+ за README, 0.22.1 вимагає >=3.9; MIT, персональний репо Amethyst Reese, 32 відкритих issue. Операції на одному з'єднанні виконуються послідовно. — [aiosqlite GitHub](https://github.com/omnilib/aiosqlite), [PyPI](https://pypi.org/project/aiosqlite/)
- Pony 0.7.20 має обмеження `<3.15`: не ставиться на Python 3.15. — [PyPI JSON pony](https://pypi.org/pypi/pony/json)
- sqlite-utils 4.x (Simon Willison) — бібліотека і CLI для швидкої роботи з даними/JSON/FTS; apsw і sqlean.py версіями синхронізовані з SQLite 3.54.1. — [PyPI](https://pypi.org/project/sqlite-utils/)
- sqlfluff 4.6.0 (2026-12-03) підтримує діалект sqlite, див. п. 5.

### Inferences
- Дефолт за сценарієм: CLI/локальний інструмент — stdlib `sqlite3` (нуль залежностей, `Row` + свої dataclass-и) або SQLAlchemy Core, якщо схема росте; FastAPI/веб-сервер — SQLAlchemy 2.x (+ Alembic); SQLModel тільки якщо вже використовується Pydantic-модель як таблиця (версія 0.0.x, але активна: 18,8 тис. зірок, 28 млн/міс); async — SQLAlchemy `create_async_engine` з драйвером aiosqlite, або «голий» aiosqlite для простих скриптів.
- aiosqlite: популярна, але остання версія 2025-12-23, останній push 2026-03; для async це фактично єдиний стандарт, тож ризик помірний; не рекомендувати в sync-коді.
- apsw — для тих, кому потрібні функції SQLite, яких немає у stdlib (VFS, FTS5-токенізатори тощо) і завжди свіжа версія SQLite; sqlean.py — альтернатива модуля `sqlite3` з розширеннями; обидва нішеві.
- yoyo-migrations (остання 2024-08) і Pony (обмеження <3.15) — не рекомендувати як дефолт.
- peewee — живий (39,9 млн/міс), але типізація слабша; не дефолт для проєкту з basedpyright.

### Gaps
- Не перевірено якість типізації кожної бібліотеки (py.typed, mypy/pyright strict) — немає первинних джерел у цьому прогоні. Зі знань автора, непідтверджено: SQLAlchemy 2.x має вбудовану типізацію (`Mapped[...]`), `sqlite3` у typeshed повертає `Any` для рядків.
- Не перевірено примітки релізу aiosqlite 0.22 (чи є breaking changes) і причину паузи.
- Не вивчено SQLModel (залежність від SQLAlchemy/Pydantic, статус 0.0.x), peewee, Pony, apsw, sqlite-utils, sqlean.py детальніше; лише метадані PyPI/GitHub.
- Litestream: окремої Python-інтеграції не знайдено.
- yoyo-migrations: GitHub-репо не знайдено за адресою ollycope/yoyo-migrations (404, адреса, ймовірно, неправильна).

## 4. Міграції та обмежений ALTER TABLE

### Takeaway
Для SQLAlchemy-проєктів — Alembic з `render_as_batch=True`; для проєктів без ORM — прості нумеровані SQL-файли з `PRAGMA user_version` (самописно); для складних змін SQLite радить 12-кроковий «створи нову таблицю і перекопіюй».

### Cited Findings
- SQLite ALTER TABLE: RENAME TO, RENAME COLUMN, ADD COLUMN (без PRIMARY KEY/UNIQUE, без не-константних DEFAULT, NOT NULL потребує DEFAULT), DROP COLUMN (з обмеженнями: не PK, не UNIQUE, не в індексі/CHECK/FK/тригері/view), з 3.53.0 `ALTER COLUMN ... SET/DROP NOT NULL`. Для решти — 12-кроковий порядок: `PRAGMA foreign_keys=OFF` → `BEGIN` → зберегти індекси/тригери/view з `sqlite_schema` → `CREATE TABLE new_X` → `INSERT INTO new_X SELECT` → `DROP TABLE X` → `ALTER TABLE new_X RENAME TO X` → відновити індекси/тригери/view → `PRAGMA foreign_key_check` → `COMMIT` → `foreign_keys=ON`. Попередження: не перейменовувати спершу стару таблицю (ламає посилання у тригерах/view/FK). `PRAGMA writable_schema=ON` ризиковий. — [sqlite.org lang_altertable](https://www.sqlite.org/lang_altertable.html)
- Alembic batch: «move and copy» (reflect → нова таблиця → INSERT-SELECT → DROP → RENAME); на SQLite спрацьовує лише коли є операції, відмінні від `add_column`; `render_as_batch=True` у `context.configure()` робить autogenerate з `batch_alter_table`; `recreate='always'` форсує на будь-якій БД. Іменовані CHECK-обмеження підтримуються з Alembic 1.7; неіменовані CHECK при перестворенні губляться (з 1.20 попередження); для drop неіменованих FK потрібен `naming_convention`. Batch не працює з увімкненими foreign keys (цільову таблицю видаляють): на SQLite `PRAGMA foreign_keys` має бути вимкнено під час міграції. — [Alembic batch docs](https://alembic.sqlalchemy.org/en/latest/batch.html)
- Alembic 1.20.1 (2026-10-22), 240 млн завантажень/міс. — [PJ](https://pypi.org/pypi/alembic/json), [PS](https://pypistats.org/)
- Практики в тестах міграцій: `command.upgrade(cfg, "head")`, потім downgrade; `pytest-alembic` має вбудовані перевірки (одна голова, base→head, відповідність моделям, up/down). — [pytest-alembic](https://pypi.org/project/pytest-alembic/), зведення пошуку

### Inferences
- Пастка: Alembic і `PRAGMA foreign_keys=ON` у `env.py`; для SQLite-міграцій краще вимикати FK на час міграції (поза транзакцією) і робити `foreign_key_check` після; правило для Claude.
- Для проєктів без SQLAlchemy `user_version` + пронумеровані `.sql` (кожна міграція в одній транзакції; DDL у SQLite транзакційний) — найменше залежностей; але це саме «ручне» рішення, готової популярної бібліотеки, окрім yoyo (давня) й Alembic, не знайдено.
- Правило: імена для всіх constraints (`naming_convention`) з першого дня, щоб batch-міграції працювали.

### Gaps
- `PRAGMA user_version` описаний лише через ALTER-сторінку побічно; первинної сторінки `pragma.html` не отримано; практики «user_version-міграцій» без джерела.
- yoyo-migrations: статус і SQLite-підтримка не вивчені (остання версія 9.0.0, 2024-08-10).
- Режими `auto`/`never` у `recreate` Alembic на сторінці не названі явно.

## 5. Лінтери і статичні перевірки

### Takeaway
Ruff S608 ловить SQL, зібраний форматуванням рядків (вкладка flake8-bandit); для `.sql`-файлів є sqlfluff (діалект sqlite) і швидший sqruff. Інструментів перевірки SQL всередині Python-рядків для SQLite знайдено мало.

### Cited Findings
- Ruff S608 `hardcoded-sql-expression`: позначає рядки, схожі на SQL, зібрані через конкатенацію/`%`/`format`/f-string; додано в ruff v0.0.245; відповідає Bandit B608; рекомендація — параметризовані запити. Сторінка не описує обмежень чи статусу preview. — [Ruff S608](https://docs.astral.sh/ruff/rules/hardcoded-sql-expression/)
- sqlfluff підтримує діалект sqlite (з оговоркою про можливу неповноту): `sqlfluff lint --dialect sqlite path/` або `dialect = sqlite` у `.sqlfluff`. — [sqlfluff](https://github.com/sqlfluff/sqlfluff), [CLI docs](https://docs.sqlfluff.com/en/stable/reference/cli.html)
- sqruff (Rust, ставиться через pip) читає ті ж конфіги, діалект sqlite; відома пастка: правило AM02 переписує UNION на UNION DISTINCT, чого SQLite не приймає, тож його виключають; один порівняльний огляд радить sqruff для швидкого легкого лінтингу, sqlfluff для гнучкості і діалектів. — [sqruff docs](https://github.com/quarylabs/sqruff/blob/main/docs/usage/configuration.md), [towardsdev порівняння](https://towardsdev.com/sqlfluff-vs-sqruff-which-sql-linter-is-right-for-you-ffa02d2bc3f4) (вторинне)
- sqlfluff/sqruff/pgFormatter читають лише `.sql`-файли, SQL у рядках Python не бачать. — зведення пошуку за [sqruff](https://github.com/quarylabs/sqruff)
- sqlfluff 4.6.0 (2026-12-03), 11,1 млн завантажень/міс, 10 048 зірок; pushed 2026-12-07. — [PJ/PS/GH](https://pypi.org/project/sqlfluff/)

### Inferences
- Для Python-проєктів з SQLite: у ruff увімкнути `S` (принаймні S608) у `pyproject.toml`; SQL-файли (міграції) лінтити sqruff або sqlfluff з `dialect = sqlite`; sqruff швидший, але менш повний.
- S608 ловить лише очевидні випадки (рядок + форматування); динамічні імена таблиць/колонок з білого списку дають хибні спрацьовування, які потрібно подавляти `# noqa: S608` з поясненням (висновок із принципу роботи правила).

### Gaps
- Не вивчено повний список ruff-правил, що стосуються SQL (S608 — єдине знайдене). Інших ruff-перевірок `sqlite3`-використання (наприклад, незакриті з'єднання) не підтверджено.
- Проблеми типізації basedpyright/pyright з `sqlite3` (рядки `Any`, `Row`, `fetchone()` повертає `Any`) у цьому прогоні не перевірено; джерела не знайдено.
- semgrep-правила для SQL-ін'єкції в Python/sqlite3 не перевірено.
- Швидкість і частоту хибних спрацьовувань sqlfluff/sqruff на SQLite-файлах не вимірювано.
- Squawk (лише Postgres) згаданий у завданні; альтернативи для SQLite-міграцій не знайдено.

## 6. Тестування з pytest

### Takeaway
`:memory:` швидкий для простих тестів, але БД належить одному з'єднанню; для міграцій і пулів зручніше реальні файли в `tmp_path`.

### Cited Findings
- In-memory (`sqlite:///:memory:`) швидкий і ізольований, але «належить з'єднанню, що його відкрило», тож пул async-двигуна побачить порожню БД; один проєкт через це всюди використовує файли в `tmp_path`; pawamoy (FastAPI+Alembic) робить `sqlite:///{tmp_path}/db.sqlite`. — зведення пошуку за [pawamoy](https://pawamoy.github.io/posts/testing-fastapi-ormar-alembic-apps/), [PR emanuelturtula](https://github.com/emanuelturtula/portfolio/pull/34); вторинне
- Гібрид: один раз прогнати повні міграції у тимчасовий файл і копіювати знімок у shared-cache in-memory БД на кожен тест. — [yayimorphology](https://yayimorphology.org/sqlalchemy-testing-with-alembic-migrations.html); вторинне, одне джерело
- Тести міграцій: `command.upgrade(cfg, "head")` на свіжій БД; `pytest-alembic` (`pytest --test-alembic`, фікстура `alembic_runner`); обережно: міграції, що проходять на SQLite, можуть поводитись інакше на Postgres/MySQL. — [pytest-alembic](https://pypi.org/project/pytest-alembic/)
- 3.13+: `ResourceWarning` для незакритих з'єднань, тож фікстури мають закривати з'єднання. — [What's New 3.13](https://docs.python.org/3.13/whatsnew/3.13.html)

### Inferences
- Рекомендація для rule: фікстура з реальним SQLite (файл у `tmp_path` або `:memory:`) замість моків драйвера; фікстура закриває з'єднання (`yield` + `close()`); окремий тест «міграції від нуля до head дають схему, яку очікують модель/код».
- Для швидкості — `:memory:` у юніт-тестах, `tmp_path` у інтеграційних і міграційних.

### Gaps
- Не знайдено первинного джерела з порівнянням швидкості `:memory:` проти `tmp_path`.
- Shared-cache (`file::memory:?cache=shared`) і його застарілість/проблеми з блокуваннями не перевірено первинно.

## 7. Безпека

### Takeaway
Параметризація запитів обов'язкова; для недовірених файлів БД — `trusted_schema=OFF`, `DEFENSIVE`, `integrity_check`; розширення вимкнені за замовчуванням. SQLite 3.54.0+ закриває низку CVE 2026 року, тому важливо знати реальну версію бібліотеки.

### Cited Findings
- Для недовірених БД: `PRAGMA trusted_schema=OFF` (або `SQLITE_DBCONFIG_TRUSTED_SCHEMA`) на кожному з'єднанні одразу після відкриття; за потреби вимкнути тригери і view (`SQLITE_DBCONFIG_ENABLE_TRIGGER/VIEW`); `PRAGMA integrity_check`/`quick_check` першим оператором (відхилити файл при помилках); `cell_size_check=ON`; `mmap_size=0`. Для недовіреного SQL: `SQLITE_DBCONFIG_DEFENSIVE`, зменшені ліміти (приклади високої безпеки: `LIMIT_EXPR_DEPTH`=10, `LIMIT_SQL_LENGTH`=100000, `LIMIT_ATTACH`=0, `LIMIT_VARIABLE_NUMBER`=10), authorizer, `progress_handler`/`interrupt`, `hard_heap_limit64`. Сторінка зазначає, що це «не обов'язково для безпечного використання», а додатковий шар. — [sqlite.org security](https://www.sqlite.org/security.html)
- У Python є відповідники: `setconfig(sqlite3.SQLITE_DBCONFIG_DEFENSIVE, True)` (3.12+), `setlimit()`, `set_authorizer()`, `set_progress_handler()` (останні два — давні API; їх наявність у docs підтверджена лише для setconfig/setlimit у цьому прогоні). — [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- `enable_load_extension` вимкнено за замовчуванням у збірках; вмикати лише на мить завантаження (приклад у docs: `True` → `load_extension` → `False`). — [sqlite3 docs](https://docs.python.org/3/library/sqlite3.html)
- SQLite 3.55.0 (2026-12-07): новий `SQLITE_LIMIT_CTES` проти DoS з ворожого SQL; DEFENSIVE блокує `CREATE INDEX` на shadow-таблицях; DDL блокується під час запису в ту саму таблицю. 3.54.1 (2026-10-16): виправлено heap-overflow лише на 32-бітних збірках. 3.54.0 (2026-10-09): ALTER TABLE відхиляє імена колонок ROWID/OID, authorizer для функцій у DEFAULT. Сторінка changes не називає CVE-номерів для релізів 2026. — [sqlite.org changes](https://www.sqlite.org/changes.html)
- CVE 2026 (за трекером OffSeq, не перевірено в офіційних записах): виправлені у 3.54.0 — CVE-2026-119379 (heap overflow у session extension, High 8.5), -119378 (use-after-free у R-Tree), -119375 (читання непроініціалізованої памʼяті через WAL з малим page size), -119591, -119376 (stack exhaustion), -119377 (обхід authorizer); CVE-2026-145576 (zipfile, виправлено у 3.53.2); CVE-2026-119586 (CLI command injection через `.recover`, до 3.54.1, виправлення не знайдено). — [OffSeq, приклад](https://radar.offseq.com/threat/sqlite-before-3540-heap-buffer-overflow-via-session-extension-sessionupdatefind-cve-2026-119379-cfe82674801f7938); вторинне, неперевірено
- Ruff S608 / Bandit B608 для SQL-ін'єкцій (див. п. 5); офіційна рекомендація — параметри `?`/`:name`, не форматування рядка. — [Ruff S608](https://docs.astral.sh/ruff/rules/hardcoded-sql-expression/)

### Inferences
- Параметри не можна підставити для імен таблиць/колонок: їх брати лише з білого списку (правило для Claude).
- Python з вбудованим старим SQLite (python.org 3.12/3.13 → 3.45.3 за застарілою вікі) не має виправлень 2026 року; для обробки недовірених БД варто перевіряти `sqlite3.sqlite_version` і, за потреби, брати `apsw`/`sqlean.py` (3.54.1 на 2026-11) або свіжу збірку Python.
- Для більшості локальних застосунків ризик низький; чек для hooks — лише S608 і підказка про версію.

### Gaps
- CVE-перелік не підтверджено первинно (NVD/sqlite.org); номери й оцінки взято з одного трекера, номери CVE виглядають нетипово — перевірити до використання в репортах.
- Не з'ясовано, яку саме версію SQLite постачають поточні python.org/uv збірки Python 3.12–3.15.
- Практичні приклади захищеного відкриття недовіреної БД у Python (`sqlite3`) не знайдено первинно.

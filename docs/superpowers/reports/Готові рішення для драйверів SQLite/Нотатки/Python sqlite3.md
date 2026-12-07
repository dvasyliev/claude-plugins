# Python `sqlite3` (stdlib): готові рішення і найкращі практики, станом на 2026-12-07

Метод: pypi.org JSON API, pypistats.org API, api.github.com, raw.githubusercontent.com, docs.python.org, docs.astral.sh, skills.sh (сторінки й `/api/search`), локальні запуски `uv` 0.13.12 на macOS arm64. Завантаження PyPI: «за останні 30 днів» (включно з CI і транзитивними залежностями). Те, що вже є в попередніх нотатках (`SQLite для Python і Node/Нотатки/Python.md` та `.../Скіли та правила для агентів.md`), тут не повторюється, окрім місць, де я перевіряв або доповнював.

## 1. Типізація: як typeshed/basedpyright бачить `sqlite3`, і чи потрібні пакети

### Takeaway
Окремий пакет для типів не потрібен: stubs `sqlite3` вбудовані в typeshed (його ж ставить basedpyright). Але рядки там `Any`: `fetchone()`, `fetchall()`, `fetchmany()`, `Cursor.__next__`, `Row[...]` повертають `Any`. У режимі `recommended` basedpyright це дає попередження `reportAny` на кожне використання результату, тож рядок треба одразу перетворювати на типізовану структуру (dataclass/NamedTuple/TypedDict/pydantic).

### Cited Findings
- typeshed `stdlib/sqlite3/__init__.pyi`: `Connection.execute(self, sql: str, parameters: _Parameters = ..., /) -> Cursor`; `Cursor.fetchone(self) -> Any` (у коментарі: `None` свідомо не включено, щоб уникнути хибних спрацьовувань); `fetchall() -> list[Any]`; `fetchmany(size: int | None = 1) -> list[Any]`; `__next__() -> Any`; `__iter__() -> Self`. — [typeshed sqlite3/__init__.pyi](https://raw.githubusercontent.com/python/typeshed/main/stdlib/sqlite3/__init__.pyi)
- `class Row(Sequence[Any])`; `Row.__getitem__(key: int | str) -> Any`, зріз повертає `tuple[Any, ...]`; `keys() -> list[str]`. `row_factory` має тип `type[Row] | Callable[[Cursor, tuple[Any, ...]], object] | None`, тобто власна фабрика може повертати будь-який `object`, але `fetchone()` усе одно оголошений як `Any`. — [typeshed](https://raw.githubusercontent.com/python/typeshed/main/stdlib/sqlite3/__init__.pyi)
- Гілка Python 3.12+ у stubs: `Connection.__init__(database, timeout=5.0, isolation_level="DEFERRED", check_same_thread=True, factory, cached_statements, uri=False, autocommit=...)`; властивість `autocommit` типізована як `int` (бо там можуть бути `True`/`False`/`LEGACY_TRANSACTION_CONTROL`). — [typeshed](https://raw.githubusercontent.com/python/typeshed/main/stdlib/sqlite3/__init__.pyi)
- basedpyright: `reportAny` позначає будь-яке використання значення типу `Any`; `reportExplicitAny` забороняє явний `Any`. Обидва: `warning` у пресеті `recommended`, `error` у `all`, `none` в інших. — [WebSearch-зведення з docs.basedpyright.com](https://docs.basedpyright.com/v1.25.0/benefits-over-pyright/new-diagnostic-rules/) (текст сторінки напряму не читав)
- Практика інших проєктів з базами даних: заміна позиційних `fetchone()`-рядків на іменовані frozen-класи через хелпери запитів; або вимкнення `reportAny`/`reportExplicitAny` і ruff `ANN401`, або baseline попереджень. Приклади — про psycopg і pydantic, не про `sqlite3`. — [Meiva PR #8478](https://github.com/zhiyuan-zhang0206/Meiva/pull/8478), [disco-executors PR #6](https://github.com/jonasdedden/disco-executors/pull/6), [litellm PR #49986](https://github.com/BerriAI/litellm/pull/49986)
- Пакетів `types-*` для `sqlite3` не потрібно (stdlib). Ліб, що додають типізацію поверх «голого» `sqlite3` без ORM, окремо не шукав, крім перелічених нижче.

### Inferences
- Для harness-правила: «не повертати `Row`/`Any` з функцій доступу до даних; кожен запит загорнути у функцію з типізованим результатом (`-> list[User]`)»; найпростіше — `row_factory` з `dataclass`/`NamedTuple` або `Row` + явне перетворення. Якщо в проєкті `reportAny` = warning/error, голий `row["x"]` у бізнес-коді гарантовано його викличе.
- `Connection.row_factory = sqlite3.Row` приносить зручність доступу за іменем, але не типи; це лише ергономіка.

### Gaps
- Не перевірив, чи basedpyright (остання версія) постачає власні stubs з виправленням `fetchone() -> Any | None`; за typeshed на дату перевірки це `Any`.
- Не читав сторінку конфігурації basedpyright про `reportAny` безпосередньо.

## 2. Пакети поряд із `sqlite3`: міграції, утиліти, тестові хелпери

### Takeaway
Готової популярної бібліотеки міграцій для «голого» `sqlite3` немає. `sqlite-migrate` Саймона Віллісона архівований (2026-07-07) і перенесений у `sqlite-utils` 4, але його `Database` вимагає легасі-режиму транзакцій, тобто несумісний з рекомендованим `autocommit=False`. `yoyo-migrations` формально живий, але остання версія 2024-08. Найпрактичніше: самописний `PRAGMA user_version` + нумеровані `.sql`. Спеціальних pytest-плагінів для `sqlite3` не існує.

### Cited Findings
Метадані (PyPI JSON / pypistats на 2026-12-07):

| Пакет | Версія (дата) | Завантажень/міс | Python | Що робить | Висновок |
|---|---|---|---|---|---|
| [sqlite-utils](https://pypi.org/project/sqlite-utils/) | 4.2.2 (2026-11-29) | 1 237 648 | >=3.10 | CLI + бібліотека: створення таблиць, вставки з JSON/CSV, FTS, трансформації, з 4.x ще й міграції; 2 335 зірок, push 2026-12-04 | Корисний як CLI для розвідки/імпорту даних; як залежність застосунку з `sqlite3` — обережно (див. нижче) |
| [sqlite-migrate](https://pypi.org/project/sqlite-migrate/) | 0.2 (2026-07-07) | 102 281 | >=3.10 | Пакет сумісності: «Compatibility package for sqlite-utils migrations»; репо **archived**, 89 зірок | Не брати: використовувати `sqlite_utils.Migrations` |
| [yoyo-migrations](https://pypi.org/project/yoyo-migrations/) | 9.0.0 (2024-08-10) | 1 285 212 | н/д | SQL-міграції, багато СУБД | Лише для порівняння; 2+ роки без релізу |
| [SQLitey](https://pypi.org/project/SQLitey/) | 0.3.0 (2026-11-15) | 404 | >=3.11 | Тонка типізована обгортка над `sqlite3`, `migrate(directory)` застосовує нумеровані `.sql`, версія в `PRAGMA user_version` | Занадто нова/мало використовується (404/міс); приклад патерну, не залежність. Зрілість не перевіряв |
| [sqlite-minutils](https://pypi.org/project/sqlite-minutils/) | 4.0.3 (2024-12-01) | 4 611 | >=3.9 | Форк sqlite-utils без CLI | Не брати |
| [sqlean.py](https://pypi.org/project/sqlean.py/) | 3.54.1.0 (2026-11-26) | 525 089 | >=3.10 | Дропін-заміна `sqlite3` з розширеннями sqlean і свіжим SQLite | Лише якщо потрібна свіжа версія SQLite чи розширення |
| `pysqlite-migrations`, `sqlite3-migrations`, `sqlite-migrator`, `migrate-sqlite`, `pytest-sqlite`, `pytest-sqlite3` | н/д | н/д | н/д | На PyPI JSON API 404 («не існує») на 2026-12-07 | Не існують |

- `sqlite-utils` migrations: функції отримують `sqlite_utils.Database`, групуються `Migrations("name")` + декоратор `@migrations()`, застосування `migrations.apply(db)` або CLI `sqlite-utils migrate db.db path/migrations.py`; стан — таблиця `_sqlite_migrations`, **не** `user_version`; кожна міграція в транзакції разом із записом про неї; `VACUUM`/`enable_wal()` потребують `transactional=False`; формат таблиці сумісний із sqlite-migrate. — [Database migrations docs](https://sqlite-utils.datasette.io/en/stable/migrations.html), [sqlite-migrate README](https://github.com/simonw/sqlite-migrate)
- `sqlite_utils.Database` може обгорнути готове `sqlite3.Connection`, але лише з **дефолтною** (легасі) обробкою транзакцій; з `autocommit=True/False` кидає `TransactionError`. — [sqlite-utils Python API](https://sqlite-utils.datasette.io/en/stable/python-api.html)
- Типовий DIY-патерн: впорядкований список/файли `0001_init.sql`, на старті читати `PRAGMA user_version`, застосувати наступні, ставити `user_version` у тій самій транзакції; пастки: `executescript` може неявно закомітити; `PRAGMA` не параметризується (потрібне форматування числа); `schema_version` не чіпати. — [eskerda.com](https://eskerda.com/sqlite-schema-migrations-python/), [ash.dev](https://www.ash.dev/blog/simple-migration-system-in-sqlite/), [levlaz.org](https://levlaz.org/sqlite-db-migrations-with-pragma-user_version/), [declarative-підхід Rothlis](https://david.rothlis.net/declarative-schema-migration-for-sqlite/) (блоги, вторинне)
- Тести: спеціалізованих pytest-плагінів для `sqlite3` не знайдено; рекомендований патерн — звичайна фікстура з `sqlite3.connect(":memory:")` або файлу в `tmp_path`, `yield`, `close()`. Знайдені плагіни (`pytest-sqlalchemy-mock`, `pytest-postgresql`) вимагають SQLAlchemy/Postgres. — [PyPI pytest-sqlalchemy-mock](https://pypi.org/project/pytest-sqlalchemy-mock), [c13n.club](https://c13n.club/blog/2025-12-17/) (вторинне)

### Inferences
- Не додавати залежність для міграцій: ~30 рядків власного коду (`user_version` + `.sql`) покривають потребу малого сайту/CLI, а єдина «справжня» бібліотека (`sqlite-utils` migrations) вимагає легасі-транзакцій і Python-функцій замість `.sql`.
- `sqlite-utils` як **dev/CLI-інструмент** (`uv tool install sqlite-utils` або `uvx sqlite-utils`) корисний для розвідки даних, імпорту CSV/JSON, `sqlite-utils schema`; у залежності застосунку його не тримати.
- Для тестів плагін не потрібен; harness може поставити готову фікстуру в `conftest.py`.

### Gaps
- Не читав README `SQLitey` повністю; залежності/зрілість не оцінював.
- Не шукав інших нішевих мігратор-пакетів за межами PyPI-пошуку «user_version» (пошук знайшов лише SQLitey).
- Не перевірив, які версії `sqlite-utils` введено migrations (docs не вказують).

## 3. Лінтери і статичні перевірки

### Takeaway
У ruff для `sqlite3` реально працює лише S608 (SQL, зібраний форматуванням). Правила на незакриті з'єднання немає: SIM115 описує тільки файлові API. Semgrep має безкоштовні правила `formatted-sql-query` та інші, але під ліцензією Semgrep Rules License (не OSS); flake8-sql мертвий.

### Cited Findings
- Ruff S608 `hardcoded-sql-expression`: «Checks for strings that resemble SQL statements involved in some form string building operation»; приклад `"DELETE FROM foo WHERE id = '%s'" % identifier`; додано в v0.0.245; відповідає Bandit B608; рекомендує параметризовані запити; сторінка не згадує обмежень чи статусу preview. — [Ruff S608](https://docs.astral.sh/ruff/rules/hardcoded-sql-expression/)
- Ruff SIM115 `open-file-with-context-handler`: охоплює «a wide array of IO calls … such as `open`, `pathlib.Path(...).open()`, `tempfile.TemporaryFile()` or `tarfile.TarFile(...).gzopen()`»; `sqlite3.connect` на сторінці не названо. — [Ruff SIM115](https://docs.astral.sh/ruff/rules/open-file-with-context-handler/) (чи покриває його перелік у коді, не перевіряв)
- Правила, що ловлять незакрите `sqlite3.connect`: у ruff не знайдено; рантайм-захист — `ResourceWarning` з Python 3.13 (див. попередні нотатки), у pytest `-W error::ResourceWarning`.
- Semgrep (PyPI `semgrep` 1.188.0, 2026-12-02, 23,5 млн/міс): правило `python.lang.security.audit.formatted-sql-query` (severity WARNING, confidence LOW, likelihood LOW; шаблони `$DB.execute("..." % ...)`, `.format`, f-рядок і присвоєння перед `execute`); відомий issue #4078 про хибні спрацьовування на конст. значеннях. Сусідні: `python.django.security.injection.sql.sql-injection-using-db-cursor-execute...`, `python.flask.security.injection.tainted-sql-string`, `python.sqlalchemy.security.sqlalchemy-execute-raw-query`. — [semgrep-rules YAML](https://raw.githubusercontent.com/semgrep/semgrep-rules/develop/python/lang/security/audit/formatted-sql-query.yaml), [issue #4078](https://github.com/semgrep/semgrep-rules/issues/4078), [Registry sql-injection](https://registry.semgrep.dev/ruleset/sql-injection)
- Ліцензія реєстру правил: «Semgrep Rules License v1.0» (файл LICENSE репо semgrep-rules). Сам Semgrep CE безкоштовний, але ліцензія правил обмежує (зокрема комерційне використання в сервісах); деталей умов у цьому прогоні не читав. — [LICENSE](https://raw.githubusercontent.com/semgrep/semgrep-rules/develop/LICENSE), [legal](https://semgrep.dev/legal/rules-license)
- `flake8-sql` 0.4.1, останній реліз 2020-06-27, 1 599 завантажень/міс: лише стиль SQL у рядках, мертвий. — [PyPI](https://pypi.org/project/flake8-sql/)
- `sqlfluff` 4.6.0 (2026-12-03), 11,1 млн/міс; sqruff — як у попередніх нотатках; обидва читають лише `.sql`-файли. — [PyPI](https://pypi.org/project/sqlfluff/)

### Inferences
- Мінімальний набір: ruff `select = ["S608"]` (або `S`), додатково `PLW1514`/`UP` на розсуд; у pytest `filterwarnings = ["error::ResourceWarning"]` для виявлення незакритих з'єднань; sqlfluff/sqruff лише якщо в репо є `.sql`-міграції.
- Semgrep тут необов'язковий: S608 покриває той самий клас; додавати лише коли вже є в CI.
- Динамічні імена таблиць/колонок з білого списку дають S608 хибні спрацьовування (висновок із принципу правила); потрібен `# noqa: S608` з поясненням.

### Gaps
- Чи спрацьовує SIM115 на `sqlite3.connect` (перелік у коді) не перевірено; правила PLW1514 (`unspecified-encoding`) для sqlite3 не стосується — не досліджував.
- Умови Semgrep Rules License не читав; чи вимагає семгреп реєстр логіну для `--config p/python`, не перевіряв.
- Не знайдено правила Bandit/ruff на `executescript` чи `enable_load_extension`.

## 4. Версія SQLite у збірках Python і перевірки в CI

### Takeaway
Версія SQLite залежить від збірки Python: на моїй машині uv-збірки 3.13/3.14/3.15 мають SQLite 3.54.1, а старі uv-збірки (3.11.15, 3.12.13) і системні мають 3.50.4 чи 3.51.0. Тому перевірку `sqlite3.sqlite_version` варто мати в CI/на старті. `main` у python-build-standalone пінить SQLite 3.54.1.

### Cited Findings
- Локальні запуски `uv run --python X python -I -c "import sqlite3; print(sqlite3.sqlite_version)"` (uv 0.13.12, macOS arm64, 2026-12-07; власний вимір, не опублікований реліз-нотатками): 3.11.15 → 3.50.4; 3.12.13 → 3.50.4; 3.13.18 → 3.54.1; 3.14.10 → 3.54.1; 3.15.2 → 3.54.1; Homebrew 3.14.8 → 3.54.1; системний Apple 3.9.6 → 3.51.0. Збірки 3.11/3.12 у кеші uv, ймовірно, старші за останній реліз python-build-standalone (за пошуком, останні 3.12.16/3.13.18), тож на свіжій установці 3.12 версія може бути вищою. — власні запуски
- Репозиторій python-build-standalone: поточна гілка `main` у `cpython-unix/build-sqlite.sh` містить TODO про патч до SQLite 3.54.1 («Remove when 3.54.2 or later is released»); останній реліз `20261201`. Реліз-нотатки не містять рядка з версією SQLite (перевірено лише перші 100 тис. символів). — [build-sqlite.sh](https://raw.githubusercontent.com/astral-sh/python-build-standalone/main/cpython-unix/build-sqlite.sh), [releases/latest](https://api.github.com/repos/astral-sh/python-build-standalone/releases/latest)
- Windows-збірки python-build-standalone мали іншу версію SQLite, ніж офіційний CPython (issue 2025-06: 3.47.1 проти 3.49.1); чи виправлено — невідомо. — [issue #666](https://github.com/astral-sh/python-build-standalone/issues/666)
- `sqlite3.sqlite_version`/`sqlite_version_info` — версія завантаженої бібліотеки; python-sqlite-скіл рекомендує крок 0: перевірити версії Python і SQLite через `uv run` + `scripts/sqlite_info.py`. — [docs](https://docs.python.org/3/library/sqlite3.html), [SKILL.md](https://github.com/mozgii/mozgii-library-skills-python/blob/HEAD/docs/v3.15/data-and-ai/python-sqlite/SKILL.md)
- Мінімальні SQLite-версії для функцій (з доків SQLite/скіла): `RETURNING` 3.35+, STRICT 3.37+ (знання автора, не підтверджено цим прогоном), `JSONB` 3.45+. — [SQLAlchemy 2.1 docs](https://docs.sqlalchemy.org/en/21/dialects/sqlite.html), [SKILL.md](https://github.com/mozgii/mozgii-library-skills-python/blob/HEAD/docs/v3.15/data-and-ai/python-sqlite/SKILL.md)
- `PRAGMA integrity_check`, `foreign_key_check` у тестах: рекомендує python-sqlite-скіл («tests check … `integrity_check` returns `ok`»), а `foreign_key_check` — крок у 12-крокових міграціях sqlite.org. — [SKILL.md](https://github.com/mozgii/mozgii-library-skills-python/blob/HEAD/docs/v3.15/data-and-ai/python-sqlite/SKILL.md), [lang_altertable](https://www.sqlite.org/lang_altertable.html)

### Inferences
- Тест-перевірка в проєкті: `assert sqlite3.sqlite_version_info >= (3, N, 0)`, де N — мінімум, що потрібен схемі (RETURNING = 35, STRICT = 37); у CI виводити версію в лог.
- Тест міграцій: після застосування всіх міграцій від нуля `PRAGMA integrity_check` = `[("ok",)]`, `PRAGMA foreign_key_check` порожній, `PRAGMA user_version` = числу міграцій.
- Не покладатися на таблицю «яка версія SQLite в якому Python»; перевіряти під час виконання.

### Gaps
- Немає первинного реліз-нотатка python-build-standalone з версією SQLite для кожного CPython; є тільки мій локальний вимір і `main`.
- Не перевірив Linux/Windows-збірки uv, python.org-інсталятори, Docker `python:3.x` (там системний Debian SQLite, зазвичай старіший).

## 5. Скіли для Claude Code про Python `sqlite3`

### Takeaway
Скілів із помітними установками саме для Python `sqlite3` немає. Найкращий за змістом `mozgii/.../python-sqlite` (1 установка, три Pass). Найбільший SQLite-орієнтований із чистим Python-вмістом — `sqlite-ops` (126 установок, Socket Warn).

### Cited Findings
Пошук skills.sh за «python sqlite», «sqlite3», «sqlite python», «python database» (API на 2026-12-07) підтвердив: інших Python-`sqlite3` скілів з >100 установок немає. Повний перелік SQLite-скілів, які я знайшов тоді, див. у [Скіли та правила для агентів.md](../../SQLite%20для%20Python%20і%20Node/Нотатки/Скіли%20та%20правила%20для%20агентів.md); тут лише доповнення.

**`mozgii/mozgii-library-skills-python` → `python-sqlite`** — 1 установка, first seen 2026-11-14, аудити Gen Agent Trust Hub **Pass**, Socket **Pass**, Snyk **Pass**; install: `npx skills add https://github.com/mozgii/mozgii-library-skills-python --skill python-sqlite`. Повний SKILL.md прочитано (через підсумок fetch-моделі, не дослівно); всі пункти:
1. Охоплення: модуль `sqlite3`, PRAGMA, транзакції, параметри, рядки, масові вставки, WAL, типи дат, міграції, backup, JSON, FTS5, aiosqlite; тригери: збереження даних у файлі, «database is locked», повільні вставки, міграції, бекап живої БД, повнотекстовий пошук, виклик із async.
2. Крок 0: дізнатися версії Python і SQLite (`uv run` + `scripts/sqlite_info.py`, або читання БД read-only). Python 3.12: `autocommit`, застарілі адаптери дат; 3.14: іменовані плейсхолдери з послідовністю → `ProgrammingError`, видалено `sqlite3.version`; 3.15: усі аргументи `connect()` крім `database` keyword-only; Linux-дистрибутиви можуть лінкувати старий системний SQLite.
3. Відкриття: одне з'єднання на потік; PRAGMA виставляти в режимі autocommit, потім перемкнути:
   `con = sqlite3.connect(path, autocommit=True, timeout=5.0)`; `row_factory = sqlite3.Row`; `journal_mode=WAL`; `synchronous=NORMAL`; `foreign_keys=ON`; `busy_timeout=5000`; `con.autocommit = False`. `with con:` комітить/відкочує, але не закриває; файл БД тримати в каталозі даних користувача, не поряд із кодом.
4. Режими autocommit: `False` (завжди відкрита транзакція до `commit()`/`rollback()`), `True` (кожен вираз комітиться, `BEGIN`/`COMMIT` вручну — для `BEGIN IMMEDIATE` і PRAGMA), `LEGACY_TRANSACTION_CONTROL` — дефолт, лише для старого коду.
5. Транзакції: група записів у `with con:` або всі, або жодного; `BEGIN IMMEDIATE` для «читай-потім-пиши» на autocommit-з'єднанні (інакше upgrade-deadlock, що ігнорує `busy_timeout`); при `autocommit=False` навіть `SELECT` тримає WAL-снапшот, тож після читань теж `commit()`; шаблон `BEGIN IMMEDIATE` … `COMMIT`, `except BaseException: ROLLBACK; raise`.
6. Параметри: `?` з кортежем або `:name` зі словником; жодних f-рядків для значень; одне значення = `(title,)`; ідентифікатори не параметризуються — білий список і квотування; `IN` — по одному `?` на значення.
7. Рядки: `sqlite3.Row` (доступ за іменем/індексом) або власний `row_factory` для dict.
8. Масові вставки: `executemany` в одній транзакції; для мільйонів рядків коміт кожні 10 000–100 000; upsert `ON CONFLICT … DO UPDATE`; `RETURNING id` (SQLite 3.35+).
9. PRAGMA-таблиця: `journal_mode=WAL` (на рівні файлу), `synchronous=NORMAL` з WAL, `foreign_keys=ON` (на з'єднання), `busy_timeout=5000`, `user_version` — версія схеми, `optimize` перед закриттям; файли `app.db`, `-wal`, `-shm` переміщати/видаляти разом; WAL не працює на SMB/NFS; короткі транзакції запису.
10. Дати: зберігати UTC ISO-текст або цілі Unix-секунди; зареєструвати адаптери/конвертери один раз на старті (`register_adapter(datetime, lambda d: d.astimezone(UTC).isoformat())`, `register_converter("timestamp", lambda b: datetime.fromisoformat(b.decode()))`); `PARSE_DECLTYPES`/`PARSE_COLNAMES`.
11. Міграції: `PRAGMA user_version` як лічильник; кожна міграція в `with con:` разом зі зміною версії (`con.execute(f"PRAGMA user_version = {version}")`, бо PRAGMA без параметрів); не редагувати вже випущену міграцію; перебудова таблиць — у референсі; Alembic batch — альтернатива з SQLAlchemy.
12. Backup: `Connection.backup` (`con.backup(target, pages=1024)` у `with closing(sqlite3.connect(...))`); `shutil.copy` живої БД може зіпсувати копію і пропустити `-wal`.
13. Потоки: власне з'єднання на потік або один потік-письменник; спільне з'єднання → `ProgrammingError`.
14. Перевірка (Verify): тести, що WAL і `foreign_keys` виставлені, міграції ідемпотентні, `integrity_check` = ok, ворожий ввід лишається значенням, невдалий `with` відкочується; grep на f-рядки в `execute`.
15. Анти-патерни: легасі-транзакції, спільне з'єднання, звичайний `BEGIN` для read-then-write, `time.sleep`-ретраї, `shutil.copy` живої БД, БД на мережевих дисках.
16. Чекліст із 6 пунктів: стандартний `open_db`, явне закриття й володіння потоком, лише параметри, групові записи з `BEGIN IMMEDIATE`, UTC-дати з адаптерами, міграції + `backup`. Gotchas (9): забутий commit, «database is locked», крос-потокове використання, невиконувані foreign keys, повільні коміти по рядку, корупція на мережевих шарах, незакриті з'єднання (3.13+), застарілі читання з утриманими снапшотами, бекапи без WAL-даних.
17. Референси: `references/json-and-fts5.md`, `references/async-and-concurrency.md` (aiosqlite, потоки, процеси, in-memory тестові БД), `references/schema-types-and-backups.md` (STRICT, перебудова таблиць, `VACUUM INTO`, restore), `scripts/sqlite_info.py`; «See also»: `sqlalchemy-orm`, `alembic-migrations`, `python-datetime`, `psycopg-postgres`.
— [SKILL.md](https://github.com/mozgii/mozgii-library-skills-python/blob/HEAD/docs/v3.15/data-and-ai/python-sqlite/SKILL.md), [skills.sh](https://skills.sh/mozgii/mozgii-library-skills-python/python-sqlite). Одне джерело (єдиний автор, 1 установка); у п. 3 цього скіла `foreign_keys` виставляється при `autocommit=True`, що узгоджено з документацією SQLite (PRAGMA foreign_keys no-op всередині транзакції).

**`0xdarkmatter/claude-mods` → `sqlite-ops`** — 126 установок (skills.sh API), аудити Pass / **Warn (Socket)** / Pass (з попередніх нотаток). Прочитав початок SKILL.md (перші ~9 тис. символів з сирого файлу): frontmatter (MIT; хости: sqlite3 CLI, Python sqlite3/aiosqlite, node:sqlite/better-sqlite3/bun:sqlite, D1, libSQL/Turso; `allowed-tools: Read Write Bash`); дерево «де проблема» (повільний запит → EXPLAIN QUERY PLAN; locked/BUSY → WAL + busy_timeout + BEGIN IMMEDIATE; неправильні дані → affinity/STRICT/foreign_keys; пошук/JSON → FTS5; edge → D1; корупція/бекап → operations); «measurement discipline» (вимірювати оператор, звітувати латентність і rows scanned, не довіряти wall-clock CLI, медіана 10+ запусків); «доведи користь індексу заздалегідь» (той самий запит по колонці з існуючим індексом); таблиця читання `EXPLAIN QUERY PLAN` (SEARCH/COVERING INDEX/SCAN/TEMP B-TREE); таблиця індексованості предикатів (LIKE '%x%' неіндексований, expression index, partial index); таблиця конкурентності (SQLITE_BUSY vs SQLITE_LOCKED, upgrade-deadlock DEFERRED → `BEGIN IMMEDIATE`, WAL, зростання `-wal`) і блок PRAGMA (WAL, busy_timeout, foreign_keys, synchronous NORMAL). Решту (референси) не читав. — [SKILL.md](https://raw.githubusercontent.com/0xDarkMatter/claude-mods/main/skills/sqlite-ops/SKILL.md)
- Той самий автор: `python-database-ops` (56 установок) і `python-database-patterns` (25) — це SQLAlchemy 2.0 + Postgres/asyncpg, не `sqlite3` (прочитано SKILL.md `python-database-ops`). — [SKILL.md](https://raw.githubusercontent.com/0xDarkMatter/claude-mods/main/skills/python-database-ops/SKILL.md), [skills.sh search](https://skills.sh/api/search?q=python%20database)

**Малі й нерелевантні (skills.sh, 2026-12-07)**
- `alicanerdogan/dotfiles/sqlite3-best-practices`: 2 установки, 1 зірка, first seen 2026-09-04, аудити Pass×3; зміст — конвенції схеми (PascalCase однина, ULID-ключі, `created_at/updated_at/archived_at`, foreign keys, без boolean-колонок, іменування індексів, JSON у TEXT); без Python-коду. — [skills.sh](https://skills.sh/alicanerdogan/dotfiles/sqlite3-best-practices)
- `codeatcode/oss-ai-skills/sqlite`: 21 установка, 32 зірки, first seen 2026-04-07, аудити Pass×3; загальний вступ до SQLite з розділом Python Integration (решту сторінка не показала). — [skills.sh](https://skills.sh/codeatcode/oss-ai-skills/sqlite)
- Інші згадані в пошуку (лише опис): `CarlosSolrac/sqlite-skill` (локальні `.db` через sqlite3 CLI/Python, DuckDB як альтернатива; у таблиці інструментів шляхи WinGet автора), `caronyan-gh/sqlite-named-query` (стан проєкту в SQLite лише через іменовані запити в файлах), `truongnat/skills/sql-data-access-pro`, `narumiruna/skills/python-peewee` (22 установки, peewee). — [WebSearch-підсумок](https://github.com/CarlosSolrac/sqlite-skill), [sqlite-named-query](https://github.com/caronyan-gh/sqlite-named-query)

### Inferences
- Для harness: `python-sqlite` (mozgii) покриває майже всі теми з переліку питань, але 1 установка/один автор/два тижні історії; вирішувати між «рекомендувати» і «вписати його пункти у власне правило». Його пункти п. 3–15 можна взяти як чекліст.
- `sqlite-ops` має сенс лише для діагностики продуктивності; Socket Warn і зайвий D1-вміст.

### Gaps
- Повний SKILL.md `sqlite-ops` і референси не читав; тексти сторінок skills.sh `python-sqlite` отримав через підсумок fetch-моделі (не дослівно), тому перелік вище перефразований.
- Не читав SKILL.md `CarlosSolrac/sqlite-skill`, `sql-data-access-pro`, `codeatcode/.../sqlite`, `python-database-patterns`.
- Не перевіряв скіли, яких немає в `/api/search` за запитами вище.

## 6. Готові правила для агентів (CLAUDE.md / AGENTS.md / Cursor / Copilot)

### Takeaway
Готових правил про Python `sqlite3` у відомих каталогах не знайшов; у цьому прогоні перевіряв лише веб-пошуком. Корисного готового «чеклісту» дають самі скіли (п. 5) і шаблон claudify.tech із попередніх нотаток.

### Cited Findings
- Пошуки «cursor rules / AGENTS.md / copilot instructions sqlite python» у цьому прогоні виконані лише через skills-пошук і загальний пошук (WebSearch повернув мірорі скілів, не каталоги правил). Окремих файлів `.cursor/rules`/AGENTS.md про Python `sqlite3` не знайдено. — [WebSearch](https://skills.lc/slurpyb/registry/slurpyb-registry-files-skills-sqlite-ops-skill-md) (лише підтвердження мірорів скіла sqlite-ops)
- Раніше знайдений шаблон CLAUDE.md для SQLite (claudify.tech) і назви правил `drizzle-sqlite` залишаються найближчими готовими матеріалами — див. [Скіли та правила для агентів.md](../../SQLite%20для%20Python%20і%20Node/Нотатки/Скіли%20та%20правила%20для%20агентів.md).

### Inferences
- Правила для harness доведеться складати самим з п. 7 цих нотаток і чекліста `python-sqlite`.

### Gaps
- Не відкривав `PatrickJS/awesome-cursorrules`, cursor.directory, GitHub-пошук `AGENTS.md sqlite3` напряму; «немає» означає «не знайдено пошуком».

## 7. Найкращі практики API `sqlite3` (перевірено за docs.python.org і FastAPI)

### Takeaway
Для нового коду на 3.12+: `autocommit=False` (рекомендоване значення), PRAGMA виставляти в `autocommit=True`-режимі до перемикання, закривати з'єднання через `contextlib.closing`, у FastAPI використовувати звичайні `def` ендпоінти з з'єднанням на запит, свої адаптери для дат.

### Cited Findings
- Сигнатура: `sqlite3.connect(database, *, timeout=5.0, detect_types=0, isolation_level='DEFERRED', check_same_thread=True, factory=sqlite3.Connection, cached_statements=128, uri=False, autocommit=sqlite3.LEGACY_TRANSACTION_CONTROL)`; `timeout` — секунди очікування блокування (5 за замовчуванням); `isolation_level` не діє, якщо `autocommit` не LEGACY; `autocommit` додано в 3.12, «default will change to `False` in a future Python release»; у 3.15 усі параметри крім `database` лише keyword (3.15 не має інших змін `connect()` у цьому розділі). — [docs.python.org sqlite3](https://docs.python.org/3/library/sqlite3.html)
- `check_same_thread=False`: «the connection may be accessed in multiple threads; write operations may need to be serialized by the user to avoid data corruption». `threadsafety`: single-thread 0, multi-thread 1 (модуль можна ділити, з'єднання ні), serialized 3; динамічний з 3.11. — [docs](https://docs.python.org/3/library/sqlite3.html)
- `detect_types`: `PARSE_DECLTYPES | PARSE_COLNAMES`; за замовчуванням 0 (вимкнено); `PARSE_COLNAMES` має пріоритет над типом колонки. — [docs](https://docs.python.org/3/library/sqlite3.html)
- URI: `sqlite3.connect("file:tutorial.db?mode=ro", uri=True)`, спроба запису → `OperationalError: attempt to write a readonly database`; схема має бути `file:`. — [docs, SQLite URIs](https://docs.python.org/3/library/sqlite3.html)
- Контекстний менеджер: `with con:` комітить при успіху, відкочує при винятку або невдалому коміті; «neither implicitly opens a new transaction on entry nor closes the connection … consider using `contextlib.closing()`»; при `autocommit=False` після коміту/відкоту нова транзакція відкривається неявно. — [docs](https://docs.python.org/3/library/sqlite3.html)
- `Connection.backup(target, *, pages=-1, progress=None, name='main', sleep=0.250)` працює при одночасному доступі інших клієнтів; з 3.7. `iterdump(*, filter=None)` — SQL-дамп, `filter` (LIKE-шаблон) з 3.13. `Row`: ітерація, порівняння, `len()`, доступ за ім'ям/індексом, `keys()`, зрізи з 3.5. — [docs](https://docs.python.org/3/library/sqlite3.html)
- Рецепти адаптерів/конвертерів зі сторінки docs: для `date`, `datetime`, «timestamp» (ISO та epoch); рецепт `adapt_datetime_iso` відкидає tzinfo, `adapt_datetime_epoch` повертає `int(val.timestamp())`; другий `register_adapter` для того самого типу замінює перший. Дефолтні адаптери/конвертери застаріли з 3.12 (див. попередні нотатки). — [docs](https://docs.python.org/3/library/sqlite3.html)
- `setconfig(op, enable=True, /)` / `getconfig`: доступність констант залежить від версії SQLite; документація Python **не описує** дії `SQLITE_DBCONFIG_DEFENSIVE`, лише лінкує на sqlite.org/c3ref/c_dbconfig_defensive.html (опис DEFENSIVE — у попередніх нотатках, з sqlite.org/security). — [docs](https://docs.python.org/3/library/sqlite3.html)
- Python 3.15 What's New (початок сторінки): у `sqlite3` лише CLI (автодоповнення SQL-ключових слів, таблиць, колонок і т. д.; кольорові повідомлення); розділи Deprecated/Removed не отримав (обрізано). — [What's New 3.15](https://docs.python.org/3.15/whatsnew/3.15.html)
- FastAPI: для бібліотек без `await` (більшість БД-драйверів) оголошувати ендпоінти звичайним `def`: «it is run in an external threadpool that is then awaited, instead of being called directly (as it would block the server)»; те саме для залежностей `def`; `async def` лише з бібліотеками, що підтримують `await`; «If you just don't know, use normal `def`». — [FastAPI async](https://fastapi.tiangolo.com/async/)

### Inferences
- FastAPI: `def`-залежність `get_db()` з `yield` відкриває з'єднання на запит і закриває у `finally`/`closing`; оскільки `def`-залежності й ендпоінти виконуються в різних потоках пулу, з'єднання, створене в залежності, може опинитись у іншому потоці, ніж ендпоінт, і з `check_same_thread=True` дасть `ProgrammingError`. (Висновок із docs; у FastAPI docs про це прямо не сказано — перевірити на тесті, перш ніж писати правило.) Безпечні варіанти: відкривати з'єднання всередині самого `def`-ендпоінта, або одна `def`-залежність і тіло в тому ж потоці, або `check_same_thread=False` + власне серіалізування, якщо з'єднання спільне.
- `async def` ендпоінт з синхронним `sqlite3` блокує event loop; або `def`, або `await asyncio.to_thread(...)`, або aiosqlite.
- Рекомендована для harness фабрика: `connect()` → `closing`, PRAGMA в `autocommit=True` → перемкнути на `False`; Row factory; `uri=True` + `mode=ro` для read-only утиліт/звітів.
- Для часу: зберігати UTC ISO-рядки або epoch, реєструвати власні адаптери на старті (не покладатися на застарілі дефолтні).

### Gaps
- Розділ docs про transaction control (legacy vs PEP 249) не перечитував (обрізано); його вміст — з попередніх нотаток.
- Не перевірив у FastAPI docs окремої рекомендації щодо SQLite/`check_same_thread` (у docs «SQL Databases» tutorial використовується `connect_args={"check_same_thread": False}` з SQLModel, не перевіряв у цьому прогоні).
- Python 3.15 Deprecated/Removed для `sqlite3` і дата зміни дефолту `autocommit` не підтверджені.
- `executemany`, `iterdump` для бекапів/дампів у FastAPI-контексті окремих рекомендацій не шукав.

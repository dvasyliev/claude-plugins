# Рушій SQLite: найкращі практики (станом на грудень 2026)

Примітка щодо джерел: версії й дати взяті зі сторінок sqlite.org, отриманих через WebFetch (стиснуті перескази малою моделлю, не дослівні копії). Остання версія за changes.html: 3.55.0 (2026-12-07). Усе, що з одного вторинного джерела, позначено.

## 1. Налаштування з'єднання (PRAGMA)

### Takeaway
Базовий набір для застосунку: `journal_mode=WAL`, `synchronous=NORMAL`, `foreign_keys=ON`, `busy_timeout` (кілька секунд) на кожному з'єднанні; `PRAGMA optimize` перед закриттям або періодично. Лише `journal_mode=WAL` зберігається у файлі; решта діє на одне з'єднання, тож ставити їх треба при кожному відкритті.

### Cited Findings
- WAL "persistent; after being set it stays in effect across multiple database connections" — [pragma](https://sqlite.org/pragma.html)
- `cache_size`: зміна діє лише на поточну сесію, за замовчуванням -2000 (КіБ); `default_cache_size` зберігається у файлі — [pragma](https://sqlite.org/pragma.html)
- `trusted_schema` і `legacy_alter_table`: налаштування одного з'єднання, не зберігаються (`trusted_schema` за замовчуванням ON) — [pragma](https://sqlite.org/pragma.html)
- `user_version` зберігається в заголовку файлу (зміщення 60), SQLite його не використовує — [pragma](https://sqlite.org/pragma.html)
- `synchronous` у WAL: "FULL is atomic, consistent, isolated, and durable (ACID) in WAL mode"; NORMAL зберігає узгодженість WAL, але останній коміт може відкотитися після втрати живлення (довговічність втрачається, цілісність ні) — [pragma](https://sqlite.org/pragma.html)
- `foreign_keys`: нічого не робить усередині транзакції; зміна стосується всіх підготовлених на з'єднанні запитів. За замовчуванням вимкнено (за docs sqlite.org, не перепідтверджено в цьому пошуку; вважати загальновідомим) — [pragma](https://sqlite.org/pragma.html)
- `busy_timeout`: на з'єднання лише один busy handler; максимум 2147483647 мс — [pragma](https://sqlite.org/pragma.html)
- `temp_store`: зміна "immediately deletes" наявні тимчасові таблиці/індекси/тригери/вʼю — [pragma](https://sqlite.org/pragma.html)
- `mmap_size`: ліміт на базу; без імені бази стає значенням за замовчуванням для пізніше приєднаних баз — [pragma](https://sqlite.org/pragma.html)
- `PRAGMA optimize`: з 3.46.0 (2024-05-23) це "recommended way of running ANALYZE"; застосунки з optimize можуть не ставити `analysis_limit`. Ліміт, який ставить optimize, діє лише на час самого pragma. Маска за замовчуванням 0xfffe — [pragma](https://sqlite.org/pragma.html)
- Рекомендація: короткі з'єднання запускають `PRAGMA optimize;` один раз перед закриттям; довгі виконують `PRAGMA optimize=0x10002;` при відкритті, потім `PRAGMA optimize;` періодично. 0x10000 = перевірити зміну розміру всіх таблиць, 0x00002 = виконати ANALYZE де потрібно — [pragma](https://sqlite.org/pragma.html); [changes](https://sqlite.org/changes.html) (3.46.0: тимчасовий analysis limit, біт 0x10000, повторний аналіз таблиць без запису в sqlite_stat1)
- `wal_autocheckpoint`: за замовчуванням 1000 сторінок; 0 або менше вимикає — [pragma](https://sqlite.org/pragma.html)
- Значення Rails (adapter, DEFAULT_PRAGMAS): `foreign_keys=true`, `journal_mode=:wal`, `synchronous=:normal`, `mmap_size=134217728` (128 МБ), `journal_size_limit=67108864` (64 МБ), `cache_size=2000`; busy timeout окремо через опцію `timeout`; транзакції `default_transaction_mode: :immediate` — [rails sqlite3_adapter.rb](https://raw.githubusercontent.com/rails/rails/main/activerecord/lib/active_record/connection_adapters/sqlite3_adapter.rb)
- phiresky (вторинне, 2020, оновл. 2022): `journal_mode=WAL`, `synchronous=normal`, `mmap_size=30000000000`, `temp_store=memory` (сам автор не певен користі), `page_size=32768` для великих blob; попередження: на 32-бітних системах mmap_size має бути значно менше 2^32; помилки I/O з mmap мають наслідки. Не згадує foreign_keys і busy_timeout — [phiresky](https://phiresky.github.io/blog/2020/sqlite-performance-tuning/)
- Fractaled Mind (вторинне): `busy_timeout=5000` у демо — [fractaledmind](https://fractaledmind.com/2024/04/15/sqlite-on-rails-the-how-and-why-of-optimal-performance/)
- WAL: `page_size` не можна змінити після входу в WAL; WAL може бути на 1-2% повільнішим для навантажень переважно на читання; погано працює з дуже великими транзакціями (повільніше понад ~100 МБ, може падати понад 1 ГБ) — [wal](https://sqlite.org/wal.html)
- `WAL2` і `BEGIN CONCURRENT`: усе ще окремі гілки, не в trunk і не в релізах; гілка begin-concurrent підтримується (злиття trunk до вересня 2026), офіційна позиція (форум, 2023): планів злиття немає. Це зведення пошуку, не пряма цитата — [пошук/форум](https://sqlite.org/forum/forumpost/fccd3d8ccf9e45b9); [timeline](https://www.sqlite.org/src/timeline?r=begin-concurrent)
- BEGIN CONCURRENT (док гілки): працює в WAL/WAL2, оптимістичні сторінкові блокування, конфлікт дає SQLITE_BUSY_SNAPSHOT, COMMIT усе одно серіалізований; рекомендує випадкові цілі ключі замість зростаючих rowid — [begin_concurrent.md](https://sqlite.org/src/doc/begin-concurrent/doc/begin_concurrent.md)

### Inferences
- Для правила агенту: у WAL `synchronous=NORMAL` — стандартний вибір; FULL лише коли втрата останніх комітів після відключення живлення неприйнятна. Консенсус Rails + phiresky + docs.
- `WAL2`/`BEGIN CONCURRENT` не можна покладати на звичайну збірку SQLite; правило має сказати "не використовувати".
- Значення `cache_size`/`mmap_size` не мають єдиного консенсусу (Rails 128 МБ проти phiresky ~30 ГБ); ставити їх як налаштування під навантаження, не як обовʼязкові.

### Gaps
- Прямого підтвердження з docs, що `foreign_keys` за замовчуванням OFF і не зберігається у файлі, у цьому пошуку не було (WebFetch не навів фрази); це загальновідомо, але перевірити на sqlite.org/foreignkeys.html.
- Не знайдено первинного джерела про те, що `synchronous` і `busy_timeout` не зберігаються (сторінка про це мовчить); практично вони per-connection.

## 2. Конкурентність

### Takeaway
Один письменник на файл; транзакції запису починати з `BEGIN IMMEDIATE` і мати `busy_timeout`; з'єднання не ділити між потоками без потреби; WAL лише на одному хості (не NFS/SMB); довгі читання блокують checkpoint.

### Cited Findings
- "SQLite only supports one writer at a time per database file"; записи зазвичай тривають мілісекунди — [whentouse](https://sqlite.org/whentouse.html)
- DEFERRED (за замовчуванням) стартує лише при першому доступі; IMMEDIATE одразу бере write-транзакцію і може отримати SQLITE_BUSY лише на початку; у WAL EXCLUSIVE і IMMEDIATE однакові — [lang_transaction](https://sqlite.org/lang_transaction.html)
- Підвищення read-транзакції до write: якщо інше з'єднання вже змінило або змінює базу, запис падає з SQLITE_BUSY — [lang_transaction](https://sqlite.org/lang_transaction.html)
- Fractaled Mind (вторинне): у DEFERRED SQLite не може безпечно повторити запит посеред транзакції і одразу кидає BUSY; IMMEDIATE бере блокування на BEGIN і дозволяє чекати; ця одна зміна прибрала майже всі 500 при 4 паралельних запитах. Також: проблема GVL у Ruby (мовна специфіка), пул з одним write-з'єднанням і окремим read-пулом — експериментально — [fractaledmind](https://fractaledmind.com/2024/04/15/sqlite-on-rails-the-how-and-why-of-optimal-performance/)
- "WAL does not work over a network filesystem"; усі процеси на одному хості — [wal](https://sqlite.org/wal.html)
- Network FS: "file locking logic is buggy in many network filesystem implementations" — [whentouse](https://sqlite.org/whentouse.html)
- Checkpoint не може скинути WAL, поки відкрита читаюча транзакція; при постійно перекритих читачах WAL росте безмежно; допомагають "reader gaps" або RESTART/TRUNCATE checkpoint (можуть блокувати читачів) — [wal](https://sqlite.org/wal.html)
- phiresky (вторинне): пом'якшення starvation: менший `wal_autocheckpoint`, `wal_checkpoint(full)` / `(truncate)`, можна з окремого процесу — [phiresky](https://phiresky.github.io/blog/2020/sqlite-performance-tuning/)
- WAL-reset баг (пошкодження БД): ймовірно присутній у 3.7.0-3.51.2, виправлено в 3.51.3 (2026-03-13) і новіших; бекпорти 3.44.6 і 3.50.7 — [wal](https://sqlite.org/wal.html); також [changes](https://sqlite.org/changes.html) (3.53.0 і 3.51.3)
- 3.51.0: краща стійкість до пошкоджень, коли застосунок ламає POSIX advisory-блокування через `close()` — [changes](https://sqlite.org/changes.html)
- 3.55.0: DDL блокується, поки інший запит на тому ж з'єднанні посеред запису в таку таблицю — [changes](https://sqlite.org/changes.html)

### Inferences
- Правило: усі транзакції, що пишуть, починати як IMMEDIATE (або одне write-з'єднання/черга записів); читання без запису лишати DEFERRED.
- Не відкривати WAL-базу на мережевому диску; у контейнерах/томах перевіряти, що том локальний.
- Мінімальна безпечна версія за WAL-баг: >= 3.51.3 (або бекпорти 3.50.7 / 3.44.6).

### Gaps
- Немає первинного джерела на "одне з'єднання на потік": документація про threading-режими (sqlite.org/threadsafe.html) не діставалась; практика загальновідома, але тут не підтверджена.
- Не з'ясовано, чи мають connection pools офіційні рекомендації від sqlite.org.

## 3. Схема

### Takeaway
Нові таблиці робити `STRICT` (3.37+); `INTEGER PRIMARY KEY` без AUTOINCREMENT; `WITHOUT ROWID` лише для складених/нечислових ключів з малими рядками; перевіряти плани через `EXPLAIN QUERY PLAN`.

### Cited Findings
- STRICT: з 3.37.0 (2021-11-27); типи лише INT, INTEGER, REAL, TEXT, BLOB, ANY; невідповідність дає SQLITE_CONSTRAINT_DATATYPE; `integrity_check`/`quick_check` перевіряють типи; інші можливості (CHECK, NOT NULL, FK, generated columns, AUTOINCREMENT) не змінюються — [stricttables](https://sqlite.org/stricttables.html)
- Сумісність STRICT: БД зі STRICT-таблицями вимагає 3.37.0+; старі версії через `writable_schema=ON` ігнорують STRICT без перевірки типів (так робить `.dump` CLI); виявляти через `quick_check` у новій версії — [stricttables](https://sqlite.org/stricttables.html)
- STRICT не є дефолтом у Rails (`strict_strings_by_default` false) — [rails adapter](https://raw.githubusercontent.com/rails/rails/main/activerecord/lib/active_record/connection_adapters/sqlite3_adapter.rb) (це про strict-рядки, не про STRICT tables; не змішувати)
- AUTOINCREMENT "imposes extra CPU, memory, disk space, and disk I/O overhead", "is usually not needed"; без нього id видалених рядків можуть повторно використовуватись — [autoinc](https://sqlite.org/autoinc.html)
- WITHOUT ROWID: корисно для нечислових/складених PK; середній розмір рядка має бути менше ~1/20 сторінки (~50 Б при 1 КіБ, ~200 Б при 4 КіБ); для одного INTEGER PK звичайна таблиця швидша; AUTOINCREMENT не дозволений; радять відкласти рішення і міряти — [withoutrowid](https://sqlite.org/withoutrowid.html)
- Для BEGIN CONCURRENT послідовні rowid і timestamp-індекси створюють гарячі сторінки (лише гілка) — [begin_concurrent.md](https://sqlite.org/src/doc/begin-concurrent/doc/begin_concurrent.md)
- JSONB: 3.45.0 (2024) переписав JSON-функції на JSONB; 3.51.0 додав `jsonb_each()`/`jsonb_tree()`; 3.53.0 `jsonb_array_insert()` — [changes](https://sqlite.org/changes.html)
- 3.53.0 змінив перетворення float у текст на 17 значущих цифр за замовчуванням — [changes](https://sqlite.org/changes.html)
- 3.53.0: `ALTER COLUMN` для встановлення/зняття NOT NULL — [lang_altertable](https://sqlite.org/lang_altertable.html)
- 3.54.0: ALTER TABLE відхиляє імена колонок ROWID, _ROWID_, OID — [changes](https://sqlite.org/changes.html)

### Inferences
- Для дат у STRICT-таблицях: або TEXT ISO-8601, або INTEGER unix; джерела цього пошуку не вирішують суперечку, вибір має бути один на проєкт.
- Правило може вимагати `STRICT` для всіх нових таблиць, пам'ятаючи про вимогу 3.37+ для всіх читачів файлу (в тому числі старі системні libsqlite).

### Gaps
- Не діставались: datatype3.html (type affinity), lang_datefunc.html, json1.html, gencol.html, partial indexes, queryplan: не опрацьовано; поради про дати, generated columns, CHECK, partial indexes у цих нотатках без джерела.
- Спори "ISO-8601 текст проти unix integer" не досліджено.

## 4. Міграції

### Takeaway
Підтримується RENAME TO/COLUMN, ADD COLUMN, DROP COLUMN (з обмеженнями), з 3.53.0 ALTER COLUMN для NOT NULL; усе інше через 12-крокову перебудову таблиці в одній транзакції з `foreign_key_check`.

### Cited Findings
- Підтримувані операції та обмеження DROP COLUMN (не PK, не UNIQUE, не індексована, не в partial-індексі WHERE, не в CHECK таблиці, не в FK, не в generated column, не в тригері/вʼю) — [lang_altertable](https://sqlite.org/lang_altertable.html)
- Перебудова: `foreign_keys=OFF`; транзакція; зберегти опис індексів/тригерів/вʼю з sqlite_schema; створити нову таблицю; скопіювати; DROP старої; RENAME нової; відновити індекси/тригери/вʼю; `PRAGMA foreign_key_check`; COMMIT; повернути `foreign_keys=ON`. Помилковий порядок (спершу RENAME старої) може зіпсувати посилання — [lang_altertable](https://sqlite.org/lang_altertable.html)
- RENAME: до 3.25.0 тригери/вʼю не оновлювались; з 3.25.0 (2018-09-15) оновлюються; до 3.26.0 (2018-12-01) FK оновлювались лише при `foreign_keys=ON`, відтоді завжди, якщо не `legacy_alter_table=ON` — [lang_altertable](https://sqlite.org/lang_altertable.html)
- Сторінка не згадує зміну в 3.35; DROP COLUMN "3.35+" у завданні тут не підтверджено цією сторінкою — [lang_altertable](https://sqlite.org/lang_altertable.html)
- `user_version` у заголовку файлу, вільний для застосунку — [pragma](https://sqlite.org/pragma.html)
- `integrity_check` не знаходить помилок FOREIGN KEY; їх шукає `foreign_key_check` — [pragma](https://sqlite.org/pragma.html)
- `foreign_keys` не діє всередині транзакції, тому крок OFF треба робити до BEGIN — [pragma](https://sqlite.org/pragma.html)

### Inferences
- Міграція: `PRAGMA foreign_keys=OFF` поза транзакцією, `BEGIN IMMEDIATE`, зміни, `PRAGMA foreign_key_check` (порожній результат), `PRAGMA user_version=N`, COMMIT, `foreign_keys=ON`. DDL у SQLite транзакційний (загальновідомо, у цьому пошуку прямо не цитовано).

### Gaps
- Не підтверджено цитатою, що DDL транзакційний у SQLite; не знайдено джерела про `legacy_alter_table` у контексті міграцій окрім наведеного.
- Дата введення DROP COLUMN (3.35.0) не підтверджена за цим пошуком.

## 5. Резервні копії та довговічність

### Takeaway
Не копіювати відкриту БД файловими засобами; використовувати Online Backup API / `.backup` / `VACUUM INTO`; Litestream для безперервної реплікації; `-wal` і `-shm` — частина стану бази.

### Cited Findings
- Прямий файловий бекап вимагає shared lock (письменники чекають), падіння посеред копіювання може дати пошкоджену копію; не працює для in-memory — [backup](https://sqlite.org/backup.html)
- Online Backup API копіює інкрементально, не блокує джерело на весь час; записи з іншого процесу/з'єднання змушують перезапуск; при частих записах може не завершитись; SQLITE_BUSY можливий, потрібен busy handler — [backup](https://sqlite.org/backup.html)
- `VACUUM INTO` створює вакуумовану копію живої БД в інший файл; `sqlite3_rsync` копіює живу БД через SSH — [backup](https://sqlite.org/backup.html)
- Відокремлення БД від її WAL може втратити закомічені транзакції або пошкодити файл; `-wal`/`-shm` існують, поки є з'єднання, і лишаються після краху — [wal](https://sqlite.org/wal.html)
- CLI: `.backup ?DB? FILE` (`.save` — аліас), вимкнені в `--safe`; `.recover` відновлює більше, ніж `.dump`, який зупиняється на першому пошкодженні; невідновлені рядки йдуть у `lost_and_found` — [cli](https://sqlite.org/cli.html)
- `sqlite3_rsync`: експериментальний у 3.47.0; 3.50.0 прибрав вимогу WAL і зменшив трафік; 3.53.0 додав `-p/--port`; 3.55.0 екранує віддалені шляхи (`~`, `=`) — [changes](https://sqlite.org/changes.html)
- `quick_check` пропускає перевірку UNIQUE та узгодженості індексів, O(N) проти O(N log N) у `integrity_check` — [pragma](https://sqlite.org/pragma.html)
- Litestream: лінія v0.5.x "Actively maintained"; v0.5.0 без Age-шифрування; VFS read replicas; бекенди S3, Azure, GCS, B2, SFTP тощо — [litestream](https://litestream.io/getting-started/)
- Litestream 0.5.0 (жовтень 2025): формат LTX, point-in-time restore, компактинг (зведення пошуку, не первинне) — [Fly community/пошук](https://community.fly.io/t/sunsetting-litefs-cloud/20829)
- LiteFS: бета, v0.5.14 (квітень 2025), "low-maintenance mode", LiteFS Cloud закрито 2024-10-15; Fly не підтримує LiteFS офіційно; не використовувати з autostop/autostart на Fly Machines (ризик відкату бази); джерела розходяться щодо активності репозиторію (одне: пуш у травні 2026, інше: нічого від квітня 2025) — [docs.fly.io/litefs](https://docs.fly.io/litefs); [Fly community](https://community.fly.io/t/sunsetting-litefs-cloud/20829)
- Rails-ліра: бекап через `.backup`, не `cp` (вторинне) — [wintermeyer / ttb.software](https://ttb.software/2026/06/17/rails-8-sqlite-production-wal-litestream-when-to-choose/)

### Inferences
- Правило: бекап = `sqlite3 db ".backup 'out.db'"` або `VACUUM INTO 'out.db'` (результат не містить WAL), потім `integrity_check` на копії. Не `cp`/rsync живого файлу.
- Для хмарної реплікації єдиний чітко активний інструмент у джерелах — Litestream; LiteFS не рекомендувати як нове.

### Gaps
- Сторінка backup.html (у вигляді пересказу) не згадує `-wal` і hot journal; попередження про копіювання лише `.db` без `-wal` взято з wal.html.
- Деталі `VACUUM INTO` (зокрема що він не зберігає деякі налаштування) не опрацьовано.

## 6. Безпека

### Takeaway
Параметри бінд-змінними; для недовірених файлів: `trusted_schema=OFF`, defensive mode, `cell_size_check=ON`, `mmap_size=0`, попередня `quick_check`; тримати SQLite оновленим (мінімум 3.51.3 через WAL-reset, краще поточна гілка 3.54+/3.55).

### Cited Findings
- Недовірений SQL: `SQLITE_DBCONFIG_DEFENSIVE` ("prevents ordinary SQL statements from deliberately corrupting the database file"), нижчі `sqlite3_limit()`, authorizer, `progress_handler`/`interrupt`, `sqlite3_hard_heap_limit64()` — [security](https://sqlite.org/security.html)
- Недовірені файли БД: `trusted_schema=OFF` на кожному з'єднанні (або `SQLITE_DBCONFIG_TRUSTED_SCHEMA`/компіляція `-DSQLITE_TRUSTED_SCHEMA=0`); `SQLITE_DIRECTONLY` для користувацьких функцій; вимкнути тригери й вʼю, якщо не потрібні; додатково `integrity_check`/`quick_check`, `cell_size_check=ON`, `mmap_size=0` — [security](https://sqlite.org/security.html)
- `cell_size_check` вимкнено за замовчуванням — [pragma](https://sqlite.org/pragma.html)
- security.html не згадує `load_extension` — [security](https://sqlite.org/security.html); `sqlite3_db_config` і вимкнення завантаження розширень у цих нотатках без джерела.
- Загальна позиція sqlite.org: більшість CVE не є справжніми вразливостями, бо потребують чужого SQL або підробленого файлу — [cves](https://sqlite.org/cves.html)
- CVE-2025-6965 (цілочисельне усічення в агрегатах, OOB read): виправлено в 3.50.2 (2025-06-28); потребує ін'єкції довільного SQL — [cves](https://sqlite.org/cves.html); [пошук](https://cve.circl.lu/cve/CVE-2025-6965)
- CVE-2025-3277 / CVE-2025-29087 (`concat_ws()` з роздільником понад 2 МБ), CVE-2025-29088 / CVE-2025-52099 (`sqlite3_db_config` LOOKASIDE): виправлено в 3.49.1 — [cves](https://sqlite.org/cves.html)
- CVE-2025-7709 (пошкоджений FTS5 індекс): 3.50.3; CVE-2024-0232 (use-after-free у JSON-парсері): 3.43.2 — [cves](https://sqlite.org/cves.html)
- Згідно з тією ж сторінкою (у пересказі), 3.54.0 виправляє низку проблем (CTE/COLLATE stack exhaustion, FTS5, R-Tree, session, authorizer bypass, інформаційний витік через WAL з малим page size), 3.53.2 виправляє CVE-2026-11822/11824. Ідентифікатори виду CVE-2026-1193xx виглядають незвично; перевірити на самій сторінці перед цитуванням — [cves](https://sqlite.org/cves.html)
- 3.55.0 додає `SQLITE_LIMIT_CTES` проти DoS від ворожого SQL і виправляє багато помилок, знайдених AI-скануванням; 3.54.1 виправляє переповнення купи на 32-бітних збірках — [changes](https://sqlite.org/changes.html)
- Сторінка CVE позначає частину 2026-записів як нереальні/галюцинації ШІ — [cves](https://sqlite.org/cves.html)

### Inferences
- Мінімальна версія: >= 3.51.3 за WAL-reset (пошкодження даних); для застосунків, що відкривають чужі БД або чужий SQL, >= 3.54.0. Системні libsqlite (Debian bookworm 3.40.1 з бекпортами) можуть відставати; правило має вимагати перевірки `sqlite_version()` та вмісту бінарного пакета.

### Gaps
- Дані про `load_extension` (вимкнено за замовчуванням в API, дозволяти лише через `enable_load_extension`) не підтверджені документом у цьому пошуку.
- Параметризація запитів (bind) — загальновідома, джерела sqlite.org не зібрано.
- Первинне підтвердження номерів CVE-2026-* не отримано, лише пересказ WebFetch.

## 7. Продуктивність і коли SQLite не підходить

### Takeaway
Обгортати масові вставки в одну транзакцію, перевикористовувати підготовлені запити; N+1 у SQLite не проблема. SQLite не підходить для багатьох клієнтів через мережу, багатьох одночасних письменників, мережевих файлових систем.

### Cited Findings
- "Many Small Queries Are Efficient": запит це виклик функції в тому ж процесі, не мережевий обхід; для клієнт-серверних СУБД критика N+1 обґрунтована; доказ на одному прикладі (Fossil timeline, 50 записів, зазвичай менше 25 мс); частково аргумент про дизайн — [np1queryprob](https://sqlite.org/np1queryprob.html)
- SQLite "competes with fopen()"; для локальних даних і малої конкурентності майже завжди краще; клієнт-сервер потрібен, коли багато клієнтів надсилають SQL по мережі, багато одночасних письменників, дані на іншому пристрої, дуже великі набори; ліміт розміру 281 ТБ — [whentouse](https://sqlite.org/whentouse.html)
- WAL: менше fsync, читачі й письменники не блокують один одного — [wal](https://sqlite.org/wal.html)
- Rails тримає кеш до 1000 підготовлених запитів на з'єднання (`statement_limit`) — [rails adapter](https://raw.githubusercontent.com/rails/rails/main/activerecord/lib/active_record/connection_adapters/sqlite3_adapter.rb)

### Inferences
- Правило не повинно вимагати зливати N+1 у JOIN лише через продуктивність; N+1 стає проблемою тільки з великими пагінаціями під блокуванням запису.
- Прямого джерела на "транзакція навколо масових вставок" у цьому пошуку нема (див. Gaps), але випливає з WAL/fsync-пояснень.

### Gaps
- Не знайдено цитати з sqlite.org про вигоду від явної транзакції для bulk insert (відомий факт, FAQ).
- Бенчмарків немає.

## 8. Інструменти

### Takeaway
Офіційні: CLI (`.lint`, `.expert`, `.backup`, `.recover`, `.dbinfo`), sqldiff; `sqlite3_analyzer` застарів, замінений `.diskused` у 3.54.0. Сторонні лінтери (sqlfluff, sqlite-utils) не досліджені.

### Cited Findings
- `.lint OPTIONS` — "Report potential schema issues" (у списку допомоги; цитати про `fkey-indexes` на сторінці немає) — [cli](https://sqlite.org/cli.html)
- `.expert` — експериментальний, пропонує індекси під запит; "may be removed or the interface modified in incompatible ways"; `--sample PERCENT` за замовчуванням 0 — [cli](https://sqlite.org/cli.html)
- `sqlite3_analyzer` "is now deprecated"; `.diskused` нове в 3.54.0 — [cli](https://sqlite.org/cli.html)
- 3.54.0 прибирає завершення команд CLI рядками "go" або "/" (якщо не збірка зі спадковим прапором); 3.53.0: зайва `;` після dot-команд ігнорується (позначено "Potential incompatibility!") — [changes](https://sqlite.org/changes.html)
- `sqldiff`: у cli.html не згадано.

### Inferences
- Для CI: `PRAGMA integrity_check`, `foreign_key_check` і `.lint fkey-indexes` можна запускати як перевірку схеми на тестовій БД після міграцій (ідея, не джерело).

### Gaps
- Не досліджено: sqlfluff (діалект sqlite), sqlite-utils, інші лінтери схеми, sqldiff; не знайдено первинних джерел.
- Не підтверджено опис `.lint fkey-indexes` з первинного джерела (sqlite.org/cli.html лише список).

## 9. Реальні приклади використання

### Takeaway
Rails 8 робить SQLite повноцінним production-варіантом з WAL, відокремленими файлами для Solid Cache/Queue/Cable. Дані про Expensify, Tailscale, Fly.io, Turso не зібрані.

### Cited Findings
- Rails 8: нові застосунки у production використовують окремі файли SQLite для primary, cache, queue, cable (production_cache.sqlite3 тощо), WAL увімкнено за замовчуванням (вторинне, кілька блогів) — [wintermeyer](https://wintermeyer-consulting.de/rails/book/solid-trifecta.html); [ttb.software](https://ttb.software/2026/06/17/rails-8-sqlite-production-wal-litestream-when-to-choose/)
- Одне джерело стверджує, що Solid Cache у production за замовчуванням іде на PostgreSQL; суперечить іншим, імовірно описує інший сетап — зведення пошуку
- Рекомендації Rails за факт: див. розділ 1 (DEFAULT_PRAGMAS, IMMEDIATE за замовчуванням) — [rails adapter](https://raw.githubusercontent.com/rails/rails/main/activerecord/lib/active_record/connection_adapters/sqlite3_adapter.rb)

### Inferences
- Збіг Rails, Fractaled Mind і phiresky щодо WAL + synchronous=NORMAL + IMMEDIATE + busy timeout можна подавати як консенсус практиків; sqlite.org підтверджує механізми (WAL, IMMEDIATE), але не диктує значення.

### Gaps
- Expensify, Tailscale, Fly.io (як споживач), Turso/libSQL, Simon Willison, kerkour: не досліджувалось (ліміт викликів); жодних тверджень про них не робиться.
- Не знайдено первинного коду Rails для `busy_timeout` за замовчуванням понад те, що опція `timeout` без значення означає "no wait" (в Rails 8 може бути інакше, не перевірено).

# Готові рішення для трьох драйверів SQLite

**Готового мало: для кожного драйвера варто взяти 2-4 речі, решту харнес пише сам.** Жоден із трьох драйверів (`node:sqlite`, `better-sqlite3`, Python `sqlite3`) не має готового файлу правил для агента, жоден не має популярної бібліотеки міграцій (тож власні ~20-30 рядків на `PRAGMA user_version`), і лише для Python уже працює лінтер проти SQL, зібраного склеюванням рядків (ruff `S608`, у харнесі він уже є). Брати: скіл `jasnell/node-skills/node-sqlite` для `node:sqlite` (13 установок, Pass x3, автор співпрацює з Node.js); `better-sqlite3` ^13.2 плюс `@types/better-sqlite3` для другого драйвера, а скіл `better-sqlite3-patterns` лише умовно (5 установок); для Python нічого ставити не треба, а чекліст береться зі скіла `python-sqlite` (1 установка, його не ставити). Лінтер для Node, `oxlint-plugin-sqlite-security`, є лише кандидатом: його заявлено для better-sqlite3 і sqlite3, а на `node:sqlite` і на oxlint (JS-плагіни там досі alpha) ніхто не перевіряв, тож спершу короткий тест. ORM, конструктори запитів і Alembic за вашим рішенням поза обсягом і тут не розглядаються.

Нотатки: [node-sqlite](Нотатки/node-sqlite.md), [better-sqlite3](Нотатки/better-sqlite3.md), [Python sqlite3](Нотатки/Python%20sqlite3.md). Раніше зібране про рушій узято зі звіту [SQLite для Python і Node](../SQLite%20для%20Python%20і%20Node/SQLite%20для%20Python%20і%20Node.md); де нові нотатки його спростовують, це сказано в розділі «Що змінилося проти попереднього звіту».

Припущення, прийняті вами: рівно ці три драйвери, Next.js на власному сервері (не Vercel), Node 24. Electron і браузер тут не розглядаються.

## node:sqlite: вбудований модуль, потрібен лише скіл і власні правила

Модуль вбудований у Node, тож встановлювати нічого. Стабільність: **1.2 «кандидат у стабільні» на Node 24 LTS і 26 LTS**; статус Stable з'явиться лише в Node 27 (коміт «mark as stable» є в `27.0.0-alpha.0.2.0`, у змінах 24 і 26 його немає) ([CHANGELOG_V27](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V27.md), [коміт](https://github.com/nodejs/node/commit/76aaaca9e6)). Безпечні дефолти вже є: зовнішні ключі увімкнені, режим `defensive` увімкнений з Node 24.14, подвійні лапки як рядки вимкнені, розширення заборонені ([rules/api.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/api.md)). Але `timeout` (очікування блокування) дорівнює 0, тобто миттєва помилка `SQLITE_BUSY`, а методів `pragma()` і `transaction()` немає.

### Встановити

| Що | Версія | Рішення | Чому |
|---|---|---|---|
| `engines.node` | `>=24.15` | Так | На Node 22 модуль лишається experimental; RC почався з 24.15 / 25.7, і на локальному Node 24.18.1 `ExperimentalWarning` не виводиться ([nodejs/node#61262](https://github.com/nodejs/node/pull/61262), власний запуск у нотатках) |
| `@types/node` | лінія 24.x (24.19.4) або новіша, вирівняна з `engines` | Так | У 22.x типів `createTagStore`, `defensive`, `setAuthorizer`, `serialize` немає; перевірено розпакуванням тарболів ([@types/node](https://www.npmjs.com/package/@types/node)) |
| `vitest` | 5.1.2 | Уже в харнесі | Потрібне налаштування середовища (див. «Перевірки») |
| `@mark1russell7/sqlite` 0.8.1 | 3 тижні, один автор | Ні | Корисні ідеї (PRAGMA, `user_version`, `BEGIN IMMEDIATE`), але 52 тис. завантажень/тиждень для 3-тижневого нішевого пакета виглядає неправдоподібно ([npm](https://www.npmjs.com/package/@mark1russell7/sqlite)) |
| `@ku6epxboctuk/sqlite-up`, `@gordonb/sqlite-migrate` (JSR) | 11 завантажень/тиждень; одна версія | Ні | Занадто нові й невживані |
| `umzug` 3.8.3 | 3,48 млн/тиждень | Ні | Фреймворк-агностичний, але для `node:sqlite` треба писати власне сховище стану; це більше коду, ніж сама міграція на `user_version` ([npm](https://www.npmjs.com/package/umzug)) |
| `sqlite-vec` 0.1.9 | 1,93 млн/тиждень | Лише якщо потрібні вектори | Вимагає `allowExtension: true`, тобто послаблює безпечні дефолти |

Міграції: власний мінімум (пронумеровані `.sql`, `PRAGMA user_version`, кожна міграція в `BEGIN IMMEDIATE` ... `COMMIT`, `ROLLBACK` у `catch`). Типізованих результатів без ORM для `node:sqlite` не знайдено ([нотатки](Нотатки/node-sqlite.md)).

### Лінтери

| Інструмент | Вердикт | Деталі |
|---|---|---|
| `oxlint-plugin-sqlite-security` 2.0.5 (правило `sqlite-security/no-unsafe-query`) | Кандидат, спершу тест | Знаходить SQL, зібраний конкатенацією або шаблоном, у `.prepare()`, `.exec()`, `.run()`, `.all()`, `.get()`; 107 завантажень/тиждень, один автор, точність самозвітна; опис каже «better-sqlite3 and sqlite3», `node:sqlite` у README немає ([npm](https://www.npmjs.com/package/oxlint-plugin-sqlite-security), [repo](https://github.com/ofri-peretz/eslint)). Перевірений на oxlint 1.94; поточний 1.97.0 |
| `eslint-plugin-sqlite-security` 2.0.5 | Те саме для Next.js (там ESLint) | 1 286 завантажень/тиждень; те саме застереження |
| `eslint-plugin-secure-coding` / `oxlint-plugin-secure-coding` 6.5.14 (`no-sql-injection`) | Опційно | Загальне правило для «невідомого» хендла, теоретично підходить; не перевірено ([npm](https://www.npmjs.com/package/eslint-plugin-secure-coding)) |
| `eslint-plugin-sqlite`, `eslint-plugin-security-node`, `eslint-plugin-sql`, `eslint-plugin-security`, `@ts-safeql/eslint-plugin` | Ні | Лише better-sqlite3; 3 роки без релізів і правило під mysql; лінтер теговних `sql`-шаблонів; SQL-правила не підтверджено; лише PostgreSQL |
| Власне правило або hook із regexp на `.prepare(` / `.exec(` із `` ` `` і `${` | Запасний варіант | Кілька рядків; дешевше за залежність від alpha-плагіна |

Окремо: oxlint JS-плагіни в alpha (з 2026-03-11), не підтримують правила з типовою інформацією TypeScript ([oxc.rs](https://oxc.rs/docs/guide/usage/linter/js-plugins)). Вбудованого правила oxlint проти SQL-ін'єкцій не знайдено.

### Перевірки (тести, runtime, CI)

- У vitest файли з БД позначати `// @vitest-environment node` (або окремий node-проєкт у `test.projects`): під `jsdom` Vite не екстернує `node:sqlite`; у vitest 4.1.x був збій з подвійним префіксом `node:node:sqlite` ([vite-plus#3369](https://github.com/voidzero-dev/vite-plus/issues/3369), [vitest#10767](https://github.com/vitest-dev/vitest/pull/10767)). Чи виправлено у vitest 5, не перевірено.
- Для кожного тесту окрема `:memory:`-база з справжніми міграціями; після міграцій `PRAGMA foreign_key_check` повертає порожній масив, `PRAGMA integrity_check` повертає `ok` (`integrity_check` порушень зовнішніх ключів не знаходить, тому потрібні обидва).
- `sqlite_version()` у тесті порівнювати з мінімумом, не з константою: у Node 24.18.1 вбудована SQLite 3.53.1, у 24.19.0 за скілом 3.53.3, у 26.13.0 3.54.0 ([rules/advanced.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/advanced.md)). Таблиці «версія Node - версія SQLite» з первинного джерела немає.
- Лише на Node 26.8+: `statement.stat('fullscanStep')` для тесту «запит не робить повне сканування»; канал `'sqlite.db.query'` (24.22+/26.8+) для виявлення повільних запитів, але він показує підставлені значення, тож у CI-логи його не писати. У Node 24 до 24.22 цього немає.

### Скіли

| Скіл | Установок | Аудити (Trust Hub / Socket / Snyk) | Рішення |
|---|---|---|---|
| `jasnell/node-skills` → `node-sqlite` | 13 (93 зірки) | Pass / Pass / Pass | **Брати**, з `when` для проєктів на `node:sqlite`. Прочитано повністю (SKILL.md і три файли `rules/`): таблиця версій і стабільності, tag store, `using`, недовірений SQL (authorizer, `limits`), `defensive`, пастка «JS-число завжди REAL», portable-import. Автор співпрацює з Node.js, документація звірена на v24.22.3, v26.13.0 і main. Ризик: одне нове репо (останній push 2026-11-16), правила можуть застаріти разом з API ([skills.sh](https://skills.sh/jasnell/node-skills/node-sqlite)) |
| `erayack/sqlite-best-practices` (333), `rightnow-ai/openfang/sqlite-expert` (428) | | Pass x3 | Не брати: текст не прочитано; без прочитаного тексту вердикту немає ([skills.sh](https://skills.sh/api/search?q=sqlite)) |
| `0xdarkmatter/claude-mods` → `sqlite-ops` | 126 | Pass / **Warn** / Pass | Не брати: Socket Warn, багато про D1 |
| `moodler/liz-tracker/node-sqlite-patterns` (2), `mizchi/skills/node-sqlite-vec` (67, вектори), `photostructure/node-sqlite` (окремий пакет) | | | Не брати |

Чого в скілі `node-sqlite` немає (перевірено прочитаним текстом): значень PRAGMA (`journal_mode`, `synchronous`, `busy_timeout`), шаблону транзакції `BEGIN IMMEDIATE`/`COMMIT`/`ROLLBACK`, міграцій, `user_version`, тестів, Next.js, порівняння `iterate()` з `all()`. Саме це і має лежати у власному правилі харнеса, а те, що скіл уже каже (біндинг, tag store, `defensive`, authorizer), правило не повторює.

### Готові правила

Файлу правил для агента саме про `node:sqlite` (CLAUDE.md, AGENTS.md, Cursor, Copilot) не знайдено; це результат вебпошуку, пошуку коду на GitHub без автентифікації не було. Є лише досвід проєктів, що мігрували з better-sqlite3 на `node:sqlite`: [tldraw#11175](https://github.com/tldraw/tldraw/pull/11175), [oh-my-copilot#561](https://github.com/RobinNorberg/oh-my-copilot/pull/561), [lasterm#893](https://github.com/khiops/lasterm/issues/893). Правило пише харнес.

### Best practices

- Відкривати через одну фабрику: `new DatabaseSync(path, { timeout: 5000 })` (5000 мс це наш вибір, дефолт 0), далі `PRAGMA journal_mode=WAL`, `PRAGMA synchronous=NORMAL` через `db.exec`. `foreign_keys` тут уже 1 за замовчуванням ([підтверджено локально](Нотатки/node-sqlite.md)), але явний рядок нічого не коштує.
- Транзакції запису: власна обгортка `BEGIN IMMEDIATE` -> код -> `COMMIT`, у `catch` `ROLLBACK` лише якщо `db.isTransaction`. API синхронне, `await` усередині транзакції не ставити.
- Пастки біндингу (з скіла, для 24.x): число завжди REAL, для INTEGER у нетипізованих колонках і виразах потрібен `BigInt`; до 24.21 `boolean` кидає помилку, а `ArrayBuffer` мовчки стає NULL; до 26.10 `undefined` кидає, використовувати `null`; у tag store ніколи `?` (24.19 мовчки біндить NULL).
- Імпорт: не писати `Database` / `Statement` (є лише з 26.11); для переносимого коду `sqlite.Database ?? sqlite.DatabaseSync`, інакше `import { Database }` на Node 24 дає SyntaxError.
- Не передавати `--experimental-sqlite`, не глушити `ExperimentalWarning` глобально, не додавати better-sqlite3 чи sqlite3, якщо вистачає `node:sqlite`.
- `using db = new DatabaseSync(...)` лише в тестах і скриптах; у довгоживучому сервері закриє базу на виході з блоку.
- Бекап: функція `sqlite.backup(db, path)` повертає Promise (з 22.16 / 23.8); її розділ у документації не прочитано.
- Next.js (власний сервер): `node:sqlite` у `serverExternalPackages` не потрібен (вбудований, у списку його немає; висновок, не пряме твердження); `edge`-рантайм `node:*` не підтримує, ставити `runtime = 'nodejs'` (власні знання, не перевірено); одне з'єднання на процес через `globalThis` у dev (без джерела для `node:sqlite`) ([Next.js docs](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverExternalPackages)).

## better-sqlite3: стандартний драйвер із готовими бінарниками, скіл лише умовно

`better-sqlite3` 13.2.0 (2026-11-14, MIT, 18,58 млн завантажень/тиждень, 7 562 зірки) вимагає Node >= 22. Готові `.node`-бінарники (N-API, 8 платформ, зокрема `linux` і `linuxmusl`) лежать у самому пакеті, скрипта `install` немає, `gypfile: false` ([registry](https://registry.npmjs.org/better-sqlite3/latest), [тарбол](https://registry.npmjs.org/better-sqlite3/-/better-sqlite3-13.2.0.tgz)). 13.1.1 і новіші несуть SQLite 3.54.1; 13.1.0 не брати (збій на Windows Arm64).

### Встановити

| Що | Версія | Рішення | Чому |
|---|---|---|---|
| `better-sqlite3` | `^13.2.0`, `engines.node >= 22` | Так | Єдина залежність `node-addon-api ^8`; нова SQLite |
| `@types/better-sqlite3` | 9.6.0 (8,58 млн/тиждень) | Так | Власних типів у пакеті немає. Чи покриті нові методи 13.0 (`db.explain()`), не перевірено |
| `@blackglory/better-sqlite3-migrations` 0.2.3 | 769/тиждень, 0.x, один автор | Ні | Єдиний живий міграційний пакет, але це ~30 рядків; береться ідея `user_version` + `BEGIN IMMEDIATE` |
| `better-sqlite3-helper` (2023), `better-sqlite3-proxy`, `better-sqlite3-schema`, `ley` | | Ні | Не підтримуються, нішеві або про інше |
| `better-sqlite3-multiple-ciphers` 13.2.0 | 273 894/тиждень | Лише якщо потрібне шифрування | Форк із власними типами |
| `typesql-cli` 0.25.0, `@sqg/sqg`, `sqlx-ts` | 1 023 / 574 / 1 568 на тиждень | Ні | Генератори типів із `.sql`; малі; `sqlx-ts` має `postinstall`, що в pnpm потребує схвалення; `sqlc-gen-typescript` заморожений з 2024 |

Для pnpm: найімовірніше, `allowBuilds` для 13.x не потрібен (немає install-скрипта), але це висновок із `package.json`, а не перевірка (див. «Що перевірити»). Правило харнеса: додавати дозвіл лише якщо `pnpm ignored-builds` перелічує better-sqlite3. На Windows `npm ci` без lock-файлу все ще може викликати `node-gyp rebuild` ([#1516](https://github.com/WiseLibs/better-sqlite3/issues/1516), відкрите).

### Лінтери

| Інструмент | Вердикт | Деталі |
|---|---|---|
| `oxlint-plugin-sqlite-security` / `eslint-plugin-sqlite-security` | Кандидат, найближчий до заявленого | Заявлений саме для better-sqlite3 і sqlite3; ті самі застереження (107 і 1 286 завантажень/тиждень, alpha oxlint, самозвітна точність); для Next.js ESLint-версія |
| `eslint-plugin-sqlite` (merceyz) 1.6.1 | Опційно, лише Next.js (ESLint) | Єдиний, що перевіряє запити проти реальної схеми (`valid-query`, `typed-input`, `typed-result`); потрібен готовий `.db` у лінті; 388/тиждень, 2 зірки, peer `better-sqlite3 ^11` (з 13 дасть попередження, працездатність не перевірена), ESLint 10 не заявлений; у oxlint невідомо ([README](https://raw.githubusercontent.com/merceyz/eslint-plugin-sqlite/main/README.md)). Практичніша заміна: тест, що готує (`db.prepare`) усі запити на базі після міграцій |
| `eslint-plugin-sql`, `eslint-plugin-security-node`, `@ts-safeql/eslint-plugin` | Ні | Як для `node:sqlite` |

### Перевірки (тести, runtime, CI)

- Smoke-тест: `new Database(':memory:')`, `db.pragma('foreign_keys', { simple: true }) === 1`, `db.prepare('select sqlite_version()').pluck().get()` не менше мінімуму; після міграцій `db.pragma('foreign_key_check')` порожній і `db.pragma('integrity_check', { simple: true })` дорівнює `'ok'` (останнє виглядає закономірно, на 13.2.0 не запускалося).
- CI на чистому проєкті: `pnpm install` на pnpm 10 і 11 без запиту на схвалення збірки; на Windows `npm ci` без lock-файлу.
- Next.js `output: "standalone"`: після `next build` перевірити, що є `.next/standalone/node_modules/better-sqlite3/prebuilds/<платформа>.node`, і запустити `node .next/standalone/server.js` з одним запитом до БД на тій самій ОС і архітектурі. Це наша пропозиція, джерела немає ([нотатки](Нотатки/better-sqlite3.md)).
- Docker: збирати й запускати на однаковому libc (glibc проти musl) і архітектурі.
- `db.explain('QUERY PLAN ...')` (нове в 13.0) для тесту плану запиту.

### Скіли

| Скіл | Установок | Аудити | Рішення |
|---|---|---|---|
| `bradtaylorsf/alphaagent-team` → `better-sqlite3-patterns` | 5 | Pass / Pass / Pass | **Умовно взяти** (з `when` для проєктів на better-sqlite3). Прочитано повністю, найточніший щодо API з усіх: `db.transaction()` з `.deferred/.immediate/.exclusive`, savepoints, `db.backup()`, `serialize`, `SqliteError` з кодами, `db.inTransaction`. Мінуси: 5 установок, одне репо, лежить у плагіні `aai-stack-sqlite`; якщо не брати, правило харнеса доведеться писати повніше ([skills.sh](https://skills.sh/bradtaylorsf/alphaagent-team/better-sqlite3-patterns)) |
| `oriolrius/pki-manager-web` → `sqlite` (38) | | Pass x3 | Не брати: показує `.immediate()` як властивість без виклику (помилка) |
| `aimonk2025/cp-vibecoding` → `vibe-coding-db-bettersqlite` (2) | | не перевірено | Не брати: твердить, що WAL «per-connection»; насправді `journal_mode=WAL` зберігається у файлі |
| `fatih-developer/fth-skills` → `sqlite` (9) | | Pass x3 | Не брати: радить `AUTOINCREMENT`, широкий (Bun, Python, D1) |
| `gil00pita/lanify` → `sqlite` (1), `nhan03bit/ultrathink` → `sqlite` (1), `alicanerdogan/dotfiles` → `sqlite3-node-integration` (1) | | Pass x3 / не перевірено | Не брати: застаріле («`--experimental-sqlite`»), власні конвенції автора |
| `mattpocock/.../better-sqlite3-rebuild` | 146 | | Не брати: `npm rebuild` на 13.x не потрібен |
| `0xdarkmatter/claude-mods` → `sqlite-ops` | 126 | Socket **Warn** | Не брати |

### Готові правила

Файлу правил для агента саме про better-sqlite3 не знайдено. Найближче: PR [agentica-db#27](https://github.com/agentica-lang/agentica-db/pull/27), що задає WAL, `foreign_keys=ON` і `busy_timeout=5000` за замовчуванням. Корисний чекліст помилок агентів зібрано зі скілів: PRAGMA `foreign_keys` на кожному з'єднанні; WAL зберігається у файлі; не `AUTOINCREMENT` без потреби; булеві як 0/1; один формат часу; `.db-wal` і `.db-shm` не розділяти й не комітити; не на NFS/SMB.

### Best practices

- Відкриття: `new Database(path, { fileMustExist: true })` для наявних баз; `timeout` дефолт 5000 мс (у `node:sqlite` 0); одразу `db.pragma('journal_mode = WAL')` і `db.pragma('foreign_keys = ON')`; PRAGMA через `db.pragma()`, не через prepared statement ([api.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md)).
- `synchronous`: дистрибутив зібрано з `SQLITE_DEFAULT_WAL_SYNCHRONOUS=1`, тож у WAL це вже NORMAL; рішення про FULL приймати явно ([performance.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/performance.md)).
- Записи через `db.transaction(fn).immediate(...)` (виклик `.immediate(args)`, не властивість). Вкладені виклики стають savepoint. `async`-функцій у `db.transaction()` не ставити: після першого `await` транзакція вже закомічена. Не змішувати з ручними `BEGIN/COMMIT`. При перехопленні помилки всередині транзакції перевіряти `db.inTransaction`.
- `db.exec()` лише для SQL із файлу міграції; значення завжди через `prepare` з параметрами, prepared statements перевикористовувати.
- `.iterate()` не дозволяє змінювати БД під час ітерації (поки `unsafeMode` вимкнено); `unsafeMode` не вмикати. `defensive` увімкнений за замовчуванням.
- INTEGER за межами 2^53: `defaultSafeIntegers()` / `stmt.safeIntegers()`, тоді значення приходять як `bigint`.
- WAL без багатопроцесного доступу checkpoint starvation (WAL росте без меж) не виникає; якщо кілька процесів або потоків, раз на кілька секунд перевіряти розмір `-wal` і викликати `wal_checkpoint(RESTART)` ([performance.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/performance.md)).
- Повільні запити: worker threads, у кожного власне з'єднання; об'єкт `db` між потоками не передавати ([threads.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/threads.md)).
- `db.backup(dest)` асинхронний, база доступна під час копіювання; зміни іншим з'єднанням можуть перезапустити бекап; `db.serialize()` дає Buffer.
- Закривати на завершення (`exit`, SIGINT, SIGTERM) за прикладом із docs.
- Заборонити старий `sqlite3` (node-sqlite3) для нових проєктів (deprecated, з попереднього звіту).
- Next.js: пакет уже в автоматичному списку `serverExternalPackages` ([файл](https://raw.githubusercontent.com/vercel/next.js/canary/packages/next/src/lib/server-external-packages.jsonc)); якщо його імпортує ще один пакет-посередник, той теж треба додати (один реальний випадок із Docker, вторинне джерело, [#174](https://github.com/jciccio/open-project-manager/issues/174)). Прямий доступ до SQLite з компонента при Cache Components може пререндеритися на білді ([#86379](https://github.com/vercel/next.js/issues/86379), закрите, тіло не читали).

## Python sqlite3: нічого ставити, ruff уже є, дані загортати в типи

Stdlib-модуль без залежностей. Типи вбудовані в typeshed (їх ставить і basedpyright), окремого пакета не треба; але `fetchone()`, `fetchall()`, `fetchmany()`, `Cursor.__next__` і `Row[...]` повертають `Any` ([typeshed](https://raw.githubusercontent.com/python/typeshed/main/stdlib/sqlite3/__init__.pyi)), тож у basedpyright `reportAny` (warning у `recommended`, error у `all`) спрацьовує на кожне використання результату ([docs](https://docs.basedpyright.com/v1.25.0/benefits-over-pyright/new-diagnostic-rules/); сторінку напряму не читали).

### Встановити

| Що | Версія | Рішення | Чому |
|---|---|---|---|
| Залежності застосунку | | Нічого | stdlib |
| `sqlite-utils` | 4.2.2 (1,24 млн/міс) | Опційно, лише як dev-CLI (`uvx sqlite-utils`) | Розвідка даних, імпорт CSV/JSON, `schema`. У залежності застосунку не тримати: його міграції вимагають легасі-режиму транзакцій (з `autocommit=True/False` кидає `TransactionError`) і зберігають стан у `_sqlite_migrations`, не в `user_version` ([docs](https://sqlite-utils.datasette.io/en/stable/migrations.html)) |
| `sqlean.py` | 3.54.1.0 (525 тис./міс) | Лише якщо потрібна свіжа SQLite або розширення | Підміна `sqlite3` |
| `sqlite-migrate` 0.2 | | Ні | Репо архівовано 2026-07-07 |
| `yoyo-migrations` 9.0.0 | 2024-08 | Ні | 2+ роки без релізу |
| `SQLitey` 0.3.0 | 404/міс | Ні | Той самий патерн (`user_version` + нумеровані `.sql`), але надто нове |
| `sqlite-minutils`, `flake8-sql` (2020) | | Ні | Мертві або дублюють |
| `pytest-sqlite`, `pytest-sqlite3`, `pysqlite-migrations`, `sqlite3-migrations` | | Не існують на PyPI | |

Міграції: власні ~30 рядків (`.sql` за номерами, `PRAGMA user_version` оновлюється в тій самій транзакції; `PRAGMA` не приймає параметрів, число форматувати рядком; `executescript` може неявно закомітити).

### Лінтери

| Інструмент | Вердикт | Деталі |
|---|---|---|
| ruff `S608` (`hardcoded-sql-expression`) | **Уже є в харнесі** | Ловить SQL, зібраний `%`, `.format`, f-рядком, конкатенацією; відповідає Bandit B608 ([docs](https://docs.astral.sh/ruff/rules/hardcoded-sql-expression/)). Динамічні імена таблиць із білого списку дають хибне спрацьовування: `# noqa: S608` із поясненням |
| basedpyright `reportAny` | Уже є; потрібне правило | Кожен запит загорнути в функцію з типізованим результатом (`-> list[User]`, dataclass / NamedTuple / TypedDict); `row_factory = sqlite3.Row` дає зручність, а не типи |
| Semgrep `formatted-sql-query` | Ні | S608 покриває той самий клас; правила під Semgrep Rules License (не OSS), підтверджені хибні спрацьовування ([#4078](https://github.com/semgrep/semgrep-rules/issues/4078)) |
| `sqlfluff` 4.6.0, `sqruff` | Лише якщо в репо є `.sql`-міграції | Бачать лише файли `.sql`, не рядки в Python |
| Правило ruff на незакрите `sqlite3.connect` | Немає | SIM115 описує файлові API, `sqlite3.connect` на сторінці не названо; захист рантаймовий (див. нижче) |

### Перевірки (тести, runtime, CI)

- У pytest `filterwarnings = ["error::ResourceWarning"]`: з Python 3.13 незакрите з'єднання дає `ResourceWarning`.
- Фікстура на `sqlite3.connect(":memory:")` (юніти) або файл у `tmp_path` (міграції), `yield` і `close()`; спеціальних плагінів немає.
- Тест міграцій від нуля: `PRAGMA integrity_check` дає `[("ok",)]`, `PRAGMA foreign_key_check` порожній, `PRAGMA user_version` дорівнює числу міграцій.
- `assert sqlite3.sqlite_version_info >= (3, N, 0)` із мінімумом, потрібним схемі (`RETURNING` 3.35, `STRICT` 3.37), і версію писати в лог CI. Версія залежить від збірки Python: у вимірі нотатки (uv 0.13.12, macOS arm64) 3.11.15 і 3.12.13 несуть SQLite **3.50.4**, 3.13, 3.14, 3.15 несуть 3.54.1, системний Apple Python 3.51.0 ([нотатки](Нотатки/Python%20sqlite3.md)). 3.50.4 нижче бекпорту 3.50.7 для виправленого в 3.51.3 бага скидання WAL (див. розділ спільного).
- Тест на FastAPI: відкрити з'єднання через залежність і використати його в ендпоінті, щоб побачити `ProgrammingError` між потоками (див. «Що перевірити»).

### Скіли

| Скіл | Установок | Аудити | Рішення |
|---|---|---|---|
| `mozgii/mozgii-library-skills-python` → `python-sqlite` | 1 (перший раз 2026-11-14) | Pass / Pass / Pass | **Не ставити, але використати як чекліст** для власного правила: охоплює майже все (відкриття з `autocommit=True`, PRAGMA, потім `autocommit=False`; `BEGIN IMMEDIATE`; параметри; `executemany`; адаптери дат; міграції `user_version`; `Connection.backup`; потоки; Verify; анти-патерни). Причина відмови: одна установка, один автор, два тижні історії. Зміст відомий із підсумку fetch-моделі, не дослівно; у «See also» згадує SQLAlchemy і Alembic, їх ігнорувати ([SKILL.md](https://github.com/mozgii/mozgii-library-skills-python/blob/HEAD/docs/v3.15/data-and-ai/python-sqlite/SKILL.md)) |
| `0xdarkmatter/claude-mods` → `sqlite-ops` | 126 | Pass / **Warn** / Pass | Не ставити: Socket Warn; корисний лише для діагностики продуктивності (`EXPLAIN QUERY PLAN`, upgrade-deadlock); прочитано початок |
| `alicanerdogan/dotfiles/sqlite3-best-practices` (2), `codeatcode/oss-ai-skills/sqlite` (21) | | Pass x3 | Не ставити: схемні конвенції автора і загальний вступ |
| `python-database-ops`, `python-database-patterns` (0xdarkmatter) | 56 / 25 | | Не про `sqlite3` (SQLAlchemy + Postgres) |

Альтернатива рішенню: якщо хочете менше тексту в правилі, ставте `python-sqlite` і лишайте в правилі тільки вибір і те, що скіл не покриває; ціна цього рішення це залежність від одного нового репо.

### Готові правила

Файлу правил (`.cursor/rules`, AGENTS.md, Copilot) про Python `sqlite3` не знайдено; це результат вебпошуку, не пошуку коду. Правило харнеса складається з чекліста скіла вище і розділу «Best practices».

### Best practices

- Python 3.12+: `con = sqlite3.connect(path, autocommit=True, timeout=5.0)`; PRAGMA (`journal_mode=WAL`, `synchronous=NORMAL`, `foreign_keys=ON`, `busy_timeout=5000`) виставити в цьому режимі, бо `foreign_keys` у транзакції нічого не робить; потім `con.autocommit = False` (рекомендоване значення; дефолт `LEGACY_TRANSACTION_CONTROL` колись зміниться) ([docs](https://docs.python.org/3/library/sqlite3.html)). `timeout` тут у секундах (у `node:sqlite` у мілісекундах).
- Закривати через `contextlib.closing`: `with con:` лише комітить або відкочує, але не закриває.
- Запис «читай, потім пиши» починати з `BEGIN IMMEDIATE` (на `autocommit=True`-з'єднанні); при `autocommit=False` навіть `SELECT` тримає знімок WAL, тож після читань теж `commit()`.
- Параметри: `?` з кортежем або `:name` зі словником, жодних f-рядків; одне значення це `(x,)`; імена таблиць і колонок параметрами не підставляються, їх брати з білого списку. З 3.14 іменовані плейсхолдери з послідовністю дають `ProgrammingError`; з 3.15 усі аргументи `connect()` крім `database` лише keyword.
- Дати: зберігати UTC ISO-текст або цілі Unix-секунди; зареєструвати адаптери й конвертери один раз на старті (дефолтні застарілі з 3.12).
- Масові вставки: `executemany` в одній транзакції; для мільйонів рядків коміт кожні 10 000-100 000.
- Бекап: `Connection.backup(target, pages=...)`, не `shutil.copy` відкритої бази.
- Потоки: одне з'єднання на потік або один потік-письменник. `check_same_thread=False` лише з власним серіалізуванням записів.
- FastAPI: ендпоінти й залежності звичайним `def` (їх викликають у пулі потоків); `async def` із синхронним `sqlite3` блокує event loop, тоді `await asyncio.to_thread(...)` ([FastAPI](https://fastapi.tiangolo.com/async/)). Асинхронна обгортка `aiosqlite` це інший драйвер і в обсяг не входить.
- Для утиліт лише читання: `sqlite3.connect("file:x.db?mode=ro", uri=True)`.
- Чужі бази або чужий SQL: `con.setconfig(sqlite3.SQLITE_DBCONFIG_DEFENSIVE, True)` (3.12+; Python-документація сама дію не описує, лише лінкує на sqlite.org).
- Типи: функції доступу до даних не повертають `Row` / `Any`.

## Що спільне для всіх трьох: налаштування з'єднання і життя бази

Це короткий перелік рушія, потрібний усім трьом драйверам (деталі й джерела: [попередній звіт](../SQLite%20для%20Python%20і%20Node/SQLite%20для%20Python%20і%20Node.md)).

- Одна функція-фабрика з'єднання, через яку проходять усі відкриття. Лише `journal_mode=WAL` зберігається у файлі; `synchronous`, `foreign_keys`, `busy_timeout` діють на одне з'єднання і ставляться при кожному відкритті ([pragma](https://sqlite.org/pragma.html)).
- Значення: WAL, `synchronous=NORMAL` (у WAL найгірше це відкат останнього коміту, не пошкодження), `foreign_keys=ON`, `busy_timeout` 5000 мс (стартове значення з вторинних джерел), `PRAGMA optimize` перед закриттям короткого з'єднання.
- Записи починати як `BEGIN IMMEDIATE`; звичайний `BEGIN DEFERRED` при підвищенні читання до запису може дати миттєвий `SQLITE_BUSY` ([lang_transaction](https://sqlite.org/lang_transaction.html)). Транзакції коротші, довга читацька транзакція не дає скинути WAL.
- Нові таблиці `STRICT` (SQLite 3.37+), ключ `INTEGER PRIMARY KEY` без `AUTOINCREMENT`; значення лише через параметри; один формат дат на проєкт.
- Міграції: пронумеровані `.sql` і `PRAGMA user_version`, кожна в одній транзакції; для змін, яких `ALTER` не вміє, перебудова таблиці за кроками sqlite.org з `foreign_key_check` ([lang_altertable](https://sqlite.org/lang_altertable.html)).
- Бекап: Online Backup API, `.backup` у CLI або `VACUUM INTO`, не `cp` відкритої бази; потім `integrity_check` на копії.
- `.gitignore`: `*.db-wal`, `*.db-shm`, `*.db-journal`. Саму базу (`*.db`) не ігнорувати за замовчуванням, щоб не сховати навмисно закомічену тестову.
- Не тримати базу на NFS/SMB; на Vercel і подібних serverless-хостингах файл зникає між викликами (у нас self-hosted із постійним томом і одним інстансом).
- Версія SQLite: логувати `sqlite_version()` і попереджати, не блокувати; баг скидання WAL, що може пошкодити базу, виправлено в 3.51.3 (бекпорти 3.50.7 і 3.44.6) ([wal](https://sqlite.org/wal.html)). Номери CVE 2026 року в правила не переносити (трекери розходяться, sqlite.org позначає частину як нереальні).
- Тести на справжній базі, не на моках; `integrity_check` не знаходить порушень зовнішніх ключів, їх шукає лише `foreign_key_check`.

## Що змінилося проти попереднього звіту

Нові нотатки кращі за джерелами, тож у цих місцях діють вони.

| Тема | Раніше | Тепер (прийняти) |
|---|---|---|
| `allowBuilds` для better-sqlite3 13 | Суперечливо; Prisma-документація радила схвалити збірку | У тарболі 13.2.0 немає `install`-скрипта, `gypfile: false`, бінарники всередині: схвалення, найімовірніше, не потрібне. Раніше твердження були, ймовірно, про версії до 13. Не перевірено на реальному `pnpm install` ([registry](https://registry.npmjs.org/better-sqlite3/latest)) |
| `ExperimentalWarning` на Node 24 | Джерела розходяться | На Node 24.18.1 попередження немає; RC з 24.15 / 25.7; Node 22 лишається experimental. Точну версію, де воно зникло, первинно не підтверджено |
| Коли `node:sqlite` стане Stable | Коміт є, версії не призначено (REPLACEME) | Коміт у `27.0.0-alpha.0.2.0`; 24 LTS і 26 LTS лишаються 1.2 RC; бекпорту не знайдено |
| `foreign_keys` у `node:sqlite` | Загальне «за замовчуванням вимкнено» | У `node:sqlite` увімкнено за замовчуванням (`enableForeignKeyConstraints: true`, перевірено локально); у better-sqlite3 і Python явний `PRAGMA` потрібен |
| Лінтер проти SQL-ін'єкції в Node | «Прогалина повна» | З'явився кандидат `oxlint-plugin-sqlite-security` (створений 2026-10-25), не перевірений на `node:sqlite` |
| Скіл `node-sqlite` | Читано початок | Прочитано повністю: підтверджено, але в ньому немає PRAGMA, транзакцій, міграцій і тестів |
| Мінімальна версія Node для `node:sqlite` | `engines` 24+ | 24.15+ (RC і без шуму `ExperimentalWarning`) |
| `fetchone()` у basedpyright | Прогалина | `Any` у typeshed; потрібне правило про типізовані результати |
| Версії SQLite у збірках | Не з'ясовано | Node 24.18.1: 3.53.1; uv-збірки Python 3.11 і 3.12: 3.50.4 |

## Що додати в харнес

| # | Що | Драйвер | Де живе | Де працює |
|---|---|---|---|---|
| 1 | Правило «sqlite-node»: фабрика з'єднання, явні PRAGMA, обгортка транзакції, міграції на `user_version`, пастки біндингу, `engines`; без повторення скіла | `node:sqlite` | Правило в `.claude/rules/harness/`, модуль `sqlite`, файл для `js`; у `audit` | Підвантажується при правці JS/TS; `/audit` |
| 2 | Правило better-sqlite3: `db.transaction().immediate()`, без `async`, `db.pragma()`, `^13.2`, заборона `sqlite3`; (менше, якщо ставиться скіл) | `better-sqlite3` | Те саме, секція за вибором драйвера | Те саме |
| 3 | Правило Python: фабрика з `autocommit` (кроки вище), `closing`, `BEGIN IMMEDIATE`, типізовані результати, `noqa: S608` для білого списку, FastAPI `def` | Python `sqlite3` | Правило для `python`, `paths: **/*.py` | Правка `*.py`; `/audit` |
| 4 | Скіл `jasnell/node-skills` → `node-sqlite` | `node:sqlite` | Запис `skills` із `when` у модулі `sqlite` | Установка при setup, якщо не провалено аудит на skills.sh |
| 5 | Скіл `bradtaylorsf/alphaagent-team` → `better-sqlite3-patterns` (умовно, ваше рішення) | `better-sqlite3` | Запис `skills` із `when` | Те саме |
| 6 | `oxlint-plugin-sqlite-security` у `jsPlugins` (`.oxlintrc.json` стека `node`) і `eslint-plugin-sqlite-security` у конфігу ESLint для Next.js; лише після тесту | Обидва Node | Модуль лінтера, devDependencies | Хук після правки, `check`, CI |
| 7 | Запасне: regexp-перевірка `` ` `` + `${` в `.prepare(` / `.exec(` | Обидва Node | `fileChecks` модуля | Хук після правки |
| 8 | ruff `S608` | Python | Уже в `modules/python/ruff` | Хук, Stop, CI |
| 9 | basedpyright і правило про типізовані рядки (`reportAny`) | Python | Правило 3; налаштування вже в модулі | Хук, Stop |
| 10 | `@types/node` >= 24 (лінія за `engines`) і `@types/better-sqlite3` | `node:sqlite` / better-sqlite3 | devDependencies проєкту (рядок у правилі, не в модулі) | `tsc` |
| 11 | `// @vitest-environment node` для тестів із БД | Обидва Node | Рядок у правилі 1-2 | vitest |
| 12 | Тест-рецепт: `:memory:` і `tmp_path`, міграції від нуля, `foreign_key_check`, `integrity_check`, `sqlite_version` | Усі три | Рядок у правилах 1-3 | vitest, pytest |
| 13 | pytest `filterwarnings = error::ResourceWarning` | Python | Рядок у правилі 3 (конфіг належить модулю `pytest`) | pytest |
| 14 | `.gitignore`: `*.db-wal`, `*.db-shm`, `*.db-journal` | Усі три | Поле `gitignore` модуля `sqlite` | Коміт |
| 15 | `pre-push.d/sqlite-version`: виводить `sqlite_version()`, лише попереджає | Усі три | `.githooks/pre-push.d/` модуля | pre-push, CI |
| 16 | Секція `database-node` (опції `node:sqlite`, `better-sqlite3`); для Python секція не потрібна (один драйвер) | Node | `modules/shared/libraries/sections.json`; потрібна умова «лише з модулем `sqlite`» у `tasks/lib/libraries.mjs` | setup, `/libraries` |
| 17 | Правило Next.js: файлового SQLite на Vercel немає; `runtime = 'nodejs'`; одне з'єднання; пакет-посередник у `serverExternalPackages` | Обидва Node | Правило для `nextjs` | Правка Next.js-коду |
| 18 | Перевірка після `next build` (файл `prebuilds/<платформа>.node` у standalone) і запуск `server.js` | better-sqlite3 | Крок у CI проєкту або перевірка модуля | CI, не хук |

## Що перевірити до впровадження

1. **`oxlint-plugin-sqlite-security` на `node:sqlite` і better-sqlite3 13.** Fixture з `new DatabaseSync()` і `` db.exec(`... ${x}`) ``, і те саме для `new Database()`; oxlint 1.97 проти перевіреного 1.94; чи видає плагін правильні попередження в `jsPlugins`. Те саме для `eslint-plugin-secure-coding` і `eslint-plugin-sqlite` (peer `better-sqlite3 ^11` проти 13, ESLint 10).
2. **`pnpm allowBuilds` на 13.x.** Чистий проєкт, `pnpm install better-sqlite3@13.2.0` на pnpm 10 і 11: чи є `ERR_PNPM_IGNORED_BUILDS`; а також `npm ci` без lock-файлу на Windows ([#1516](https://github.com/WiseLibs/better-sqlite3/issues/1516)).
3. **Next.js standalone.** Чи трасування копіює потрібні `prebuilds/*.node` (або всі 27 МБ), чи потрібен `outputFileTracingIncludes`; поведінка з Turbopack; як проявляється [#86379](https://github.com/vercel/next.js/issues/86379) (прямий доступ до SQLite пререндериться на білді); чи `node:sqlite` справді не потребує `serverExternalPackages` і `runtime = 'nodejs'` у Next 16; чи робочий singleton на `globalThis`.
4. **FastAPI: пул потоків і `check_same_thread`.** З'єднання з `def`-залежності може опинитися в іншому потоці, ніж `def`-ендпоінт; у документації FastAPI про це прямо немає. Перевірити тестом, перш ніж писати правило.
5. **Підозрілі й неоднозначні числа.** 52 474 завантаження/тиждень у `@mark1russell7/sqlite` (3-тижневий пакет; ймовірно боти або дзеркала, не з'ясовано); усі завантаження npm містять CI і дзеркала, PyPI це 30 днів, тому це не мірило якості. Установки скілів (13, 5, 1) занадто малі, щоб судити про популярність.
6. **Версійні межі `node:sqlite`.** Більшість дат для 24.21 і 24.22 взято з одного файлу `rules/api.md` скіла jasnell, зі списками змін Node 24.x не звірено; не знайдено, у якому саме 24.x зникло `ExperimentalWarning`, і у якому `@types/node` з'явилися `createTagStore`/`defensive`; не знайдено таблицю «версія Node - версія SQLite» і чи доступна session extension у всіх збірках.
7. **vitest 5 із `node:sqlite`.** Ніхто не запускав; у якому релізі виправлено [vitest#10767](https://github.com/vitest-dev/vitest/pull/10767), невідомо.
8. **`@types/better-sqlite3` 9.6.0.** Чи покриває `db.explain()` та інші новинки 13.x; чи `db.pragma('integrity_check', { simple: true })` повертає саме `'ok'` на 13.2.0.
9. **Python.** Чи ловить SIM115 `sqlite3.connect`; чи останній basedpyright постачає stubs з `fetchone() -> Any | None`; що в Python 3.15 Deprecated/Removed для `sqlite3` і коли зміниться дефолт `autocommit`; версії SQLite у Linux і Windows збірках uv, у Docker-образах `python:3.x` (там системний SQLite, зазвичай старіший), чи виправлено розбіжність Windows-збірок python-build-standalone ([#666](https://github.com/astral-sh/python-build-standalone/issues/666)); чи `sqlite_version_info` 3.50.4 у uv-збірках 3.11 і 3.12 є і на свіжій установці.
10. **Непрочитане.** Розділ `backup()` у документації `node:sqlite` і докладні підрозділи `iterate/pluck/expand/raw` в API better-sqlite3; `examples/*.mjs` і `node-experimental-check` скіла jasnell; SKILL.md скілів `erayack/sqlite-best-practices`, `rightnow-ai/openfang/sqlite-expert`, `python-database-patterns`; повний `sqlite-ops`; скіл `python-sqlite` відомий із підсумку fetch-моделі, не дослівно; SKILL.md `better-sqlite3-patterns` для прямої звірки з поточним API не порівнювався.
11. **Пошук «не знайдено» означає «не знайшов вебпошуком».** Агентські правила (AGENTS.md, `.cursor/rules`) шукалися без GitHub code search, тому їхня відсутність не доведена.
12. **Загальне з попереднього звіту.** Сторінки sqlite.org (pragma, wal, lang_transaction, lang_altertable, stricttables, backup) раніше читали в стислих переказах; поріг 3.51.3, `foreign_keys` усередині транзакції, `synchronous` у WAL перед внесенням у правило звірити з дослівним текстом.

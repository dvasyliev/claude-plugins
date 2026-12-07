# node:sqlite: готові рішення і практики для harness (станом на 2026-12-07)

Метод: registry.npmjs.org і api.npmjs.org (дані на 2026-12-07, завантаження за 30.11-06.12), GitHub API, сирі файли репо, skills.sh (сторінка скіла), nodejs.org/api/sqlite.html (v26.14.0, відкрито лише перші ~100 тис. символів, розділ `backup()` не прочитано), CHANGELOG_V24/V26/V27 з nodejs/node, дистрибутив `nodejs.org/dist/index.json`, oxc.rs, nextjs.org docs, локальний запуск на Node v24.18.1. Раніше зібране (див. [Node та Electron](Node%20та%20Electron.md) у папці `SQLite для Python і Node/Нотатки/`) не повторюю, лише уточнюю там, де нове джерело його спростовує.

## 1. Пакети поруч із `node:sqlite`: типи, міграції, тестові хелпери, типізовані результати

### Takeaway
Для типів достатньо `@types/node`, але версії нижче 24.x (зокрема 22.x) не мають `createTagStore`, `defensive`, `setAuthorizer`. Готового популярного мігратора саме під `node:sqlite` немає: є кілька нових нішевих пакетів (найкращий за змістом `@mark1russell7/sqlite`, але вік ~3 тижні і дивна статистика завантажень), тож безпечніший шлях для harness - власний мінімум на `PRAGMA user_version`. Пакетів для типізованих результатів поза ORM/builder я не знайшов.

### Cited Findings
- `@types/node` latest 26.6.11 (2026-11-26), ~721 млн завантажень за тиждень; лінії: 22.x до 22.20.7, 24.x до 24.19.4, 25.x до 25.9.12 (усі 2026-11-25), 26.x 26.6.11. — [npm @types/node](https://www.npmjs.com/package/@types/node); [API](https://registry.npmjs.org/@types/node)
- Вміст `sqlite.d.ts` я розпакував з тарболів: у `@types/node@24.19.4` є `defensive`, `enableDefensive`, `setAuthorizer`, `serialize`, `class DatabaseSync implements Disposable`; у `@types/node@26.6.11` теж `class DatabaseSync` (рядок 253; класу `Database` у перших збігах grep не бачив, тож перейменування з Node 26.11 у типах, схоже, ще не відображене - перевірено лише grep-ом, не повним читанням); у `@types/node@22.20.7` є тільки `DatabaseSync`/`StatementSync` і `[Symbol.dispose]`, без `createTagStore`/`defensive`/`setAuthorizer`/`serialize` (grep не знайшов). — [@types/node 22.20.7](https://registry.npmjs.org/@types/node/-/node-22.20.7.tgz), [24.19.4](https://registry.npmjs.org/@types/node/-/node-24.19.4.tgz), [26.6.11](https://registry.npmjs.org/@types/node/-/node-26.6.11.tgz) (власний розбір файлів)
- Мігратори, що працюють з `node:sqlite` (пошук npm/JSR; жоден не має популярності):
  - `@mark1russell7/sqlite` 0.8.1 (2026-12-07, створено 2026-11-14, MIT, 34 версії за 3 тижні), "Databases on one computer through node:sqlite": `openDatabase` з PRAGMA (WAL за замовчуванням, `synchronous`, `busyTimeoutMs`), міграції за schema version (`user_version`), write-транзакція `BEGIN IMMEDIATE`, append-only event log, відновлення пошкодженого файлу; без залежностей; Node >= 22.13. Завантажень 52 474/тиждень, що виглядає неправдоподібно для 3-тижневого пакета з нішевим автором (ймовірно боти/дзеркала; не перевірено). Один автор, джерело-одиночка. — [npm](https://www.npmjs.com/package/@mark1russell7/sqlite); [README через registry](https://registry.npmjs.org/@mark1russell7%2fsqlite)
  - `@ku6epxboctuk/sqlite-up` 0.6.1 (2026-10-17, MIT), форк `sandrinodimattia/sqlite-up` (виправлення Windows-ESM-шляху); міграції і rollback, статус, транзакції, "locking"; Node 24+/Bun; працює з `node:sqlite`, `bun:sqlite`, better-sqlite3. 11 завантажень/тиждень. — [npm](https://www.npmjs.com/package/@ku6epxboctuk/sqlite-up)
  - `@gordonb/sqlite-migrate` на JSR (не npm), 0.1.0, єдина версія: `migrate(db, [fn1, fn2, ...])` над `DatabaseSync`, трекінг через `PRAGMA user_version`, лише вперед. — [JSR](https://jsr.io/@gordonb/sqlite-migrate); пошукове зведення, текст API я не відкривав
  - `@blackglory/better-sqlite3-migrations` 0.2.3 (2026-10-11, 769/тиждень) і `@blackglory/sqlite3-migrations` 0.2.3 (15/тиждень): `user_version` + `BEGIN IMMEDIATE`, але для better-sqlite3/sqlite3, не для `node:sqlite`. — [npm](https://www.npmjs.com/package/@blackglory/better-sqlite3-migrations)
  - Пакетів `node-sqlite-migrations` і `sqlite-migrations` у npm не існує (404). — [registry](https://registry.npmjs.org/sqlite-migrations)
- `umzug` 3.8.3 (2026-05-01), ~3,48 млн/тиждень: фреймворк-агностичний; про готовий storage для `node:sqlite` я не знайшов (потрібен власний `UmzugStorage`: `logMigration`, `unlogMigration`, `executed`). — [npm umzug](https://www.npmjs.com/package/umzug) (API storage - з моїх знань, не перевірено в цій сесії)
- `kysely-codegen` 0.20.0 (2026-02-16), ~3,09 млн/тиждень: генерує типи Kysely з живої БД; працює через Kysely (вихід за межі "тільки node:sqlite"; офіційного `node:sqlite` діалекту в Kysely немає, див. попередні нотатки). — [npm](https://www.npmjs.com/package/kysely-codegen)
- Типізованих результатів без ORM/builder я не знайшов: пошук "typed query results node:sqlite" повернув лише Kysely. `eslint-plugin-sqlite` (див. розділ 2) має правила `typed-result`/`typed-input`, але лише для better-sqlite3. — [WebSearch-зведення](https://kysely.dev/)
- Тестові хелпери для `node:sqlite`: окремих пакетів не знайдено. Практика: `:memory:` (`location()` повертає null) + справжні міграції; усе з `node:sqlite` у vitest має відомі проблеми (розділ 8).
- `sqlite-vec` 0.1.9 (2026-03-31), ~1,93 млн/тиждень: розширення векторів; потребує `allowExtension: true` і `loadExtension`, тож суперечить безпечним дефолтам; лише якщо потрібні вектори. — [npm](https://www.npmjs.com/package/sqlite-vec)

### Inferences
- Найменший ризик для harness: власний мінімальний мігратор (~20 рядків: `PRAGMA user_version`, пронумеровані SQL-файли, `BEGIN IMMEDIATE`/`COMMIT`/`ROLLBACK` на кожну міграцію) або `umzug` з власним storage; пакети вище надто нові/мало використовувані, щоб рекомендувати як залежність.
- Версію `@types/node` треба вирівнювати з мінімальною версією Node в `engines` (24.x або новіше), інакше агент побачить TS-помилки на `createTagStore`/`defensive`.

### Gaps
- Не перевірено вміст `umzug`-storage API і чи існує готовий `umzug`+`node:sqlite` приклад.
- Не з'ясовано, звідки 52 тис. завантажень `@mark1russell7/sqlite`; не читав його код/тести.
- Не знайдено, у якому саме `@types/node` з'явилися `createTagStore`/`defensive` (перевірено лише кінцеві точки 22.20.7/24.19.4/26.6.11).
- Не перевірено, чи є в `@types/node` 25.x типи `Database`/`Statement`.

## 2. Лінтери, oxlint, типізований SQL / codegen

### Takeaway
Єдине знайдене готове рішення, що ловить SQL, зібраний конкатенацією/шаблоном, у oxlint, - `oxlint-plugin-sqlite-security` (правило `sqlite-security/no-unsafe-query`), але воно заявлене для better-sqlite3 і sqlite3, а не для `node:sqlite`; чи ловить воно `db.prepare(...)`/`db.exec(...)` на `DatabaseSync`, прямо не підтверджено, хоча правило оперує іменами методів. oxlint JS-плагіни досі alpha. Спеціалізовані `eslint-plugin-sqlite`, `eslint-plugin-security-node` не варті уваги.

### Cited Findings
- oxlint JS plugins: статус alpha ("currently in alpha, and remain under active development"); конфіг `jsPlugins` (шлях або ім'я пакета, можна `{ name, specifier }`) + `rules: { "plugin/rule": "error" }`; задокументовані як перевірені плагіни: cypress, @e18e, mocha, playwright, react-hooks, regexp, sonarjs, storybook, @stylistic, testing-library (список не вичерпний); не підтримуються custom-формати/парсери (Vue, Svelte, Angular) і type-aware правила; API, видалені в ESLint v9 і раніше, не реалізуються. Про eslint-plugin-security, eslint-plugin-sql і sqlite сторінка не згадує. — [oxc.rs JS plugins](https://oxc.rs/docs/guide/usage/linter/js-plugins)
- Алфа-реліз JS-плагінів 2026-03-11; сумісність з ESLint v9+ API; 100% проходження власного тестового набору ESLint (33 006 тестів) за словами oxc; прискорення з JS-правилами ~4,8x замість 50-100x. — [oxc.rs blog](https://oxc.rs/blog/2026-03-11-oxlint-js-plugins-alpha); [discussion #20245](https://github.com/oxc-project/oxc/discussions/20245) (зведення пошуку для відсотків)
- oxlint latest 1.97.0 (2026-12-07), ~58 млн завантажень/тиждень. — [npm oxlint](https://www.npmjs.com/package/oxlint)
- `oxlint-plugin-sqlite-security` 2.0.5 (2026-11-26; створено 2026-10-25; MIT; 107/тиждень), перевипуск `eslint-plugin-sqlite-security` 2.0.5 (2026-11-26; 1 286/тиждень). Опис: "Oxlint SQLite security rules for better-sqlite3 and sqlite3 - detects SQL injection in raw queries built with string concatenation or template literals". README: знає sinks `.prepare()`, `.exec()`, `.run()`, `.all()`, `.get()`; відстежує taint між рядками; правило `sqlite-security/no-unsafe-query` (рекомендоване); Node >= 22.13; перевірено на oxlint 1.94.0; конфіг `"jsPlugins": ["oxlint-plugin-sqlite-security"]`. Автор Ofri Peretz, монорепо `ofri-peretz/eslint` (21 зірка, останній push 2026-12-07), метрики точності й "benchmark" - самозвіт автора. Прямої згадки `node:sqlite` у README немає. — [npm](https://www.npmjs.com/package/oxlint-plugin-sqlite-security); [README через registry](https://registry.npmjs.org/oxlint-plugin-sqlite-security); [repo](https://github.com/ofri-peretz/eslint)
- `eslint-plugin-secure-coding` 6.5.14 (2026-12-07; 7 118/тиждень) і `oxlint-plugin-secure-coding` 6.5.14 (826/тиждень): загальне правило `secure-coding/no-sql-injection` ловить побудований рядок (конкатенація або шаблон з виразами) для запитів через "невідомий" хендл, у файлах без імпорту SQL-драйвера; не слідкує за `sql += ...`. Тобто на `node:sqlite` (імпорт `node:sqlite` не є "драйвером", який плагін знає) теоретично підходить, але це висновок з опису, не перевірено. — [npm](https://www.npmjs.com/package/eslint-plugin-secure-coding); [no-sql-injection docs](https://eslint.interlace.tools/docs/security/plugin-secure-coding/rules/no-sql-injection) (зведення пошуку)
- `eslint-plugin-sqlite` (merceyz) 1.6.1, останній реліз 2026-01-04, лише 388 завантажень/тиждень; тільки better-sqlite3 (за README з попередніх нотаток); правила `valid-query`, `typed-input`, `typed-result`, `parameter-prefix`. Для `node:sqlite` непридатний, oxlint-сумісність не перевірена. — [npm](https://www.npmjs.com/package/eslint-plugin-sqlite)
- `eslint-plugin-security-node` 1.1.4, останній реліз 2024-01-03 (майже 3 роки без релізів), 69 479/тиждень; має правило `detect-sql-injection`, у README лише посилання на документацію правила; сам текст правила описує приклад `connection.query(...)` (mysql-стиль) з конкатенацією; чи ловить `.prepare()`/`.exec()` - не підтверджено. Форк `cherniavskii/...` (0 зірок). — [npm](https://www.npmjs.com/package/eslint-plugin-security-node); [rule doc](https://github.com/gkouziik/eslint-plugin-security-node/blob/master/docs/rules/detect-sql-injection.md)
- `eslint-plugin-security` 4.2.1 (2026-10-30), ~5,72 млн/тиждень: правил про SQL у реліз-опису немає (опис лише "Security rules for eslint"); окремого SQL-правила я не підтвердив. — [npm](https://www.npmjs.com/package/eslint-plugin-security)
- `eslint-plugin-sql` 3.4.1 (2026-01-12), ~266 тис./тиждень: правила `format` і `no-unsafe-query` (за заголовками README); це лінтер SQL у тегованих шаблонах `sql\`...\``, у README згадок `node:sqlite` я не знайшов. — [npm](https://www.npmjs.com/package/eslint-plugin-sql); [README](https://github.com/gajus/eslint-plugin-sql)
- `@ts-safeql/eslint-plugin` 5.4.5 (2026-11-23), ~86,7 тис./тиждень: лише PostgreSQL (з попередніх нотаток про 5.4.2). — [npm](https://www.npmjs.com/package/@ts-safeql/eslint-plugin)
- Генерація/typed SQL: sqlc TypeScript для SQLite - "Not implemented" у stable; форки з better-sqlite3 (попередні нотатки). Для `node:sqlite` я не знайшов жодного codegen. — [sqlc language support](https://docs.sqlc.dev/en/stable/reference/language-support.html)
- Власне правило під oxlint: приклад проєкту (`cadence/no-dynamic-sql-raw`), зареєстрованого через `jsPlugins` у `.oxlintrc.json` - показує, що кастомні JS-правила працюють. — [PR #92](https://github.com/teweldeH/cohort-005-project/pull/92) (зведення пошуку)
- Нативного SQL-injection правила в oxlint у результатах пошуку не знайдено. — [WebSearch-зведення](https://oxc.rs/docs/guide/usage/linter/js-plugins)

### Inferences
- Найкращий кандидат для harness: `oxlint-plugin-sqlite-security` у oxlint або `eslint-plugin-sqlite-security` у Next.js (ESLint). Перед включенням у правило потрібно швидким тестом (fixture з `new DatabaseSync()` і `` db.exec(`... ${x}`) ``) перевірити, чи плагін спрацьовує на `node:sqlite`: за описом sinks за іменами методів він має, але заявлені драйвери інші.
- Ризики: alpha JS-плагінів oxlint, мала база користувачів плагіна, одноособовий автор з самозвітною точністю.
- Дешевий запасний варіант - 5-рядкове власне правило/hook з regexp на `.prepare(`/`.exec(` з `` ` `` + `${` усередині.

### Gaps
- Не перевірено запуск `oxlint-plugin-sqlite-security` на коді з `node:sqlite` (тільки читання README).
- Не перевірено, чи `eslint-plugin-sql`/`secure-coding` працюють у `jsPlugins` oxlint на практиці (лише заява автора для `oxlint-plugin-*`).
- Не перевірено вбудовані правила oxlint `security`/`no-sql`-категорії (прямого переліку правил не відкривав).

## 3. Runtime/CI перевірки

### Takeaway
Готової обв'язки для `PRAGMA integrity_check`/`foreign_key_check` у тестах як окремого пакета я не знайшов: це 2 рядки SQL; єдине готове - рецепти в скілі `sqlite-ops` і функції відновлення в `@mark1russell7/sqlite`. Версію SQLite всередині Node перевіряти потрібно, бо вона змінюється між патчами Node.

### Cited Findings
- Версії SQLite, зашиті в Node (з meta/доків скіла jasnell): 3.53.3 у v24.19.0, 3.54.0 у v26.13.0, 3.54.1 на main (`deps: update sqlite to 3.54.1`, PR #66816 є у CHANGELOG_V27). — [rules/advanced.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/advanced.md); [CHANGELOG_V27](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V27.md)
- Локально на Node v24.18.1 `SELECT sqlite_version()` повернув `3.53.1`, тобто на 24.x версії SQLite різні між патчами (3.53.1 у 24.18.1, 3.53.3 у 24.19.0 за скілом). Попередні нотатки: SQLite 3.54.0 закрив CVE-2026-119371...-119379 (серед них session extension). Отже на 24.18.1 SQLite ще до виправлень 3.54.0. — власний запуск (Node 24.18.1, 2026-12-07); [sqlite.org/cves](https://www.sqlite.org/cves.html)
- Поточні лінійки Node (dist/index.json): v26.14.0 (2026-11-30, LTS "Lithium"), v24.23.0 (2026-11-30, LTS "Krypton"), v22.23.5 (2026-11-11, LTS "Jod"), v25.9.0 (2026-03-31, не LTS), v27.0.0-alpha.0.2.0 (2026-11-25). — [nodejs.org/dist/index.json](https://nodejs.org/dist/index.json)
- Локальні значення за замовчуванням (v24.18.1): `PRAGMA foreign_keys` = 1, `journal_mode` для `:memory:` = memory, `busy_timeout` = 0; число `5` зберігається як `integer` після `run(5)` у колонку INTEGER (affinity перетворює REAL у INTEGER) - тобто біндинг як REAL проявляється лише для TEXT/untyped/виразів, у згоді зі скілом. — власний запуск
- `statement.stat('fullscanStep')` (v26.8.0, не в 24.x) дозволяє в тесті перевірити, що запит не робить full scan. — [rules/advanced.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/advanced.md)
- `'sqlite.db.query'` diagnostics channel (v26.8.0, v24.22.0, Stability 1) публікує розгорнутий SQL і `duration`: можна підписатися в тестах/CI для виявлення повільних запитів; але канал показує підставлені значення (чутливі дані). — там само
- Готові приклади `PRAGMA integrity_check`/`foreign_key_check`: у скілі `sqlite-ops` (VACUUM/integrity_check у `operations`), у `@mark1russell7/sqlite` (recovery). Окремого пакета-чекера не знайшов. — [sqlite-ops](https://github.com/0xDarkMatter/claude-mods/blob/HEAD/skills/sqlite-ops/SKILL.md) (прочитано раніше)

### Inferences
- Мінімальна CI-перевірка (власна, без залежності): після міграцій у тесті `PRAGMA foreign_key_check` повертає порожній масив, `PRAGMA integrity_check` повертає `ok`, `sqlite_version()` >= заданого мінімуму (наприклад 3.54.1 за CVE).
- Вимагати Node >= версії, де вбудована SQLite >= 3.54.0, не можна обґрунтувати з доступних даних для 24.x (3.54.x у лінії 24 я не підтвердив) - вимагати лише перевірку `sqlite_version()` і сповіщення.

### Gaps
- Не знайдено таблиці "версія Node -> версія SQLite" з первинного джерела (лише окремі значення).
- Не знайдено, чи доступна session extension у збірці Node для всіх платформ (важливо для CVE-2026-119379).

## 4. Скіли на skills.sh і GitHub про `node:sqlite`

### Takeaway
Єдиний скіл, що цілком присвячений `node:sqlite`, - `jasnell/node-skills/node-sqlite` (13 установок, Pass/Pass/Pass). Він точний, написаний співавтором Node, має SKILL.md (~4,5 КБ) + 3 reference-файли + 7 прикладів. Решта скілів про SQLite або застарілі, або для better-sqlite3, або не для цього стека.

### Cited Findings

**`jasnell/node-skills` -> `node-sqlite`** (прочитано повністю: SKILL.md, `rules/api.md`, `rules/security.md`, `rules/advanced.md`, `meta.json`; приклади `examples/*.mjs` не читав)
- skills.sh: Installs 13; GitHub Stars 93 (GitHub API зараз 94); First Seen Nov 18, 2026; три аудити: Gen Agent Trust Hub Pass, Socket Pass, Snyk Pass. Інсталяція: `npx skills add https://github.com/jasnell/node-skills --skill node-sqlite`. Репо `pushed_at` 2026-11-16. — [skills.sh](https://skills.sh/jasnell/node-skills/node-sqlite); [GitHub API](https://api.github.com/repos/jasnell/node-skills)
- Структура: `skills/node-sqlite/SKILL.md`, `rules/api.md`, `rules/security.md`, `rules/advanced.md`, `meta.json`, `examples/` (`binding-compat.mjs`, `diagnostics.mjs`, `new-names-vtab.mjs`, `portable-basics.mjs`, `security.mjs`, `serialize.mjs`, `statement-lifecycle.mjs`); сусідній скіл `node-experimental-check`. `meta.json`: документація зафіксована на nodejs/node `ab476eccd03`, floor v24.9.0, перевірено на v28.0.0-pre (main), v26.13.0, v24.22.3, v24.19.0; 4 "discrepancies" між документацією і реальною поведінкою. — [дерево репо](https://github.com/jasnell/node-skills/tree/HEAD/skills/node-sqlite)
- Опис (frontmatter): коли використовувати - "built-in SQLite ... no npm dependency", локальні/in-memory БД, безпечний параметризований SQL, запуск недовіреного SQL, або коли хотілося б взяти better-sqlite3/sqlite3; Node.js 24+, частина потребує 24.22+/26.x. — [SKILL.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/SKILL.md)
- **SKILL.md, усі пункти:**
  1. Таблиця "feature / version / stability": module v22.5.0, без прапорця з v23.4.0/v22.13.0, 1.2 RC (v25.7.0, v24.15.0); `createTagStore` v24.9.0; `setAuthorizer` v24.10.0; `defensive`/`enableDefensive` v25.1.0, v24.12.0, увімкнено за замовчуванням v25.5.0, v24.14.0; `database.limits` v25.8.0, v24.15.0; `serialize`/`deserialize` v26.1.0, v24.16.0; bind `boolean`/`ArrayBuffer` v26.8.0, v24.21.0; `statement.close`/`[Symbol.dispose]` v26.8.0, v24.22.0; канал `'sqlite.db.query'` v26.8.0, v24.22.0 (Stability 1); `stat`, `resetStats`, `prepare({persistent})` v26.8.0 (не v24); bind `undefined` як NULL v26.10.0 (не v24); імена `Database`/`Statement` і `createModule` v26.11.0 (не v24).
  2. Банер "Experimental API": перед використанням запустити probe скіла `node-experimental-check` (або `node --version` + feature-detect) і звірити з документацією встановленої версії; якщо вона розходиться зі скілом, перемагає встановлена версія.
  3. Portable import: `import * as sqlite from 'node:sqlite'; const Database = sqlite.Database ?? sqlite.DatabaseSync;` бо на v24 `import { Database }` - SyntaxError під час лінкування.
  4. Tagged-template: `db.createTagStore()` (LRU кеш підготовлених запитів, за замовчуванням 1000), `sql.run\`INSERT ... ${name}\``, `sql.get\`SELECT ... ${id}\``; `${}` біндиться, ніколи не інтерполюється.
  5. Statements і disposal: `using db = new Database(':memory:')`; `using stmt = db.prepare(...)` (v24.22+/v26.8+) фіналізує на виході з блоку.
  6. Недовірений SQL: allowlist-авторизатор (`SQLITE_SELECT`, `SQLITE_READ`, `SQLITE_FUNCTION` -> OK, решта DENY) + `db.limits.sqlLength = 10_000` або `limits` у конструкторі.
  7. Pitfalls: JS number завжди REAL (для INTEGER - bigint; важливо для TEXT/untyped колонок, виразів, віртуальних таблиць); до v24.21 boolean кидає помилку, `ArrayBuffer` мовчки біндиться як NULL (давати `BigInt(flag)` і `new Uint8Array(ab)`); до v26.10 anonymous `undefined` кидає (використовувати `null`); ніколи `?` у SQL tag-store (v24.22+/v26 кидають `ERR_INVALID_ARG_VALUE`, v24.19 мовчки біндить NULL); `defensive` блокує редагування `writable_schema` (вимикати лише для застарілих інструментів); авторизатор не може використовувати власне з'єднання (з v24.22 `ERR_INVALID_STATE`, раніше рекурсія); на v24 `prepare({ persistent })` ігнорується; усі виклики синхронні.
  8. Don't: не додавати better-sqlite3/sqlite3, якщо `node:sqlite` вистачає, і не передавати `--experimental-sqlite`; не будувати SQL конкатенацією або нетегованим шаблоном у `exec()`; не писати `DatabaseSync` у коді лише для v26.11+.
- **`rules/api.md`** (усі пункти): `Database`/`Statement` лише з v26.11.0 (на v24.22.3 їх немає), `DatabaseSync`/`StatementSync` - deprecated alias (DEP0210/DEP0211), та сама сутність, без попередження; опції конструктора з таблицею дефолтів (`open` true, `readOnly` false, `enableForeignKeyConstraints` true, `enableDoubleQuotedStringLiterals` false, `allowExtension` false, `timeout` 0, `readBigInts`, `returnArrays`, `allowBareNamedParameters` true, `allowUnknownNamedParameters` false, `defensive` true з v25.5.0/v24.14.0, `limits` з 11 ключами); методи Database: `exec`, `prepare` (опції; SQL без інструкції кидає `ERR_INVALID_ARG_VALUE` з v26.8.0/v24.21.0), `createTagStore`, `setAuthorizer`, `enableDefensive`, `limits` (`Infinity` скидає), `serialize`/`deserialize` (deserialize фіналізує всі існуючі statements), `createModule`, `function`/`aggregate`, `loadExtension`/`enableLoadExtension` (потрібен `allowExtension: true` на конструкції), `location` (null для in-memory), `isOpen`, `isTransaction`, `open`/`close`, `[Symbol.dispose]` (v23.11.0/v22.15.0, stable з v24.2.0; повторне закриття нічого не робить), `createSession`/`applyChangeset`; Statement: `run` (`{changes, lastInsertRowid}`), `get` (undefined якщо рядка нема), `all`/`iterate` (рядки - об'єкти з null-прототипом або масиви з `returnArrays`), `close()`/dispose, `stat`, `columns`, `setReadBigInts`, `setReturnArrays`, `setAllowBareNamedParameters`, `setAllowUnknownNamedParameters`, `sourceSQL`, `expandedSQL`; правила біндингу: `?`/`?NNN`/`$x`/`:x`/`@x`, голі ключі працюють, але `$x` і `@x` одночасно неоднозначні, невідомий ключ -> `ERR_INVALID_STATE`, незабайндений параметр = NULL, типи (number -> REAL, bigint -> INTEGER з діапазоном int64, string, TypedArray/Buffer, boolean і ArrayBuffer з 26.8/24.21), INTEGER за межами безпечного діапазону без `readBigInts` -> `ERR_OUT_OF_RANGE`, BLOB читається як `Uint8Array`; SQLTagStore: `all/get/iterate/run` лише як теги, ключ кешу - буквальний текст шаблону, `size` (getter з v25.5.0/v24.13.1, раніше метод), `capacity`, `db`, `clear()`, виконання з callback того ж statement -> `ERR_INVALID_STATE`.
- **`rules/security.md`** (усі пункти): defensive mode (`SQLITE_DBCONFIG_DEFENSIVE`, `writable_schema` дає `table sqlite_master may not be modified`; відключення лише для legacy); авторизатор `(actionCode, arg1, arg2, dbName, triggerOrView)` викликається під час `prepare`, повторно при зміні схеми, відмова кидає під час `prepare()`/`exec()`; повертає OK/DENY/IGNORE (для `SQLITE_READ` IGNORE дає NULL); набір кодів (`SQLITE_SELECT`, `SQLITE_READ`, `SQLITE_INSERT`, `SQLITE_UPDATE`, `SQLITE_DELETE`, `SQLITE_FUNCTION`, `SQLITE_PRAGMA`, `SQLITE_ATTACH`, `SQLITE_CREATE_TABLE`, `SQLITE_DROP_TABLE`); allowlist безпечніший за denylist; re-entrancy (з v26.8.0/v24.22.0 виклик на тому ж з'єднанні кидає `ERR_INVALID_STATE`, інші з'єднання ок); `limits` (на конструкторі і в рантаймі; для недовіреного SQL `attach: 0`, малі `sqlLength`, `exprDepth`, `compoundSelect`, `variableNumber`, `length`, `likePatternLength`); чекліст: біндити значення; для чужого SQL - `readOnly: true` + authorizer-allowlist + `limits` + `defensive`, без `allowExtension`; для чужих файлів БД - `readOnly`, `defensive`, authorizer (бачить і тригери/в'ю); виконувати важкі запити у `Worker` (`timeout` покриває лише очікування блокувань); канал `'sqlite.db.query'` публікує розгорнутий SQL зі значеннями.
- **`rules/advanced.md`** (усі пункти): `createModule` (віртуальні таблиці; типи `INTEGER/TEXT/REAL/BLOB/ANY`; `rows` - ітерабельне; число без affinity дає REAL, потрібен bigint; пропущений hidden-аргумент приходить як `null`, тож default-параметри не працюють, використовувати `??=`); `serialize`/`deserialize` (знімок БД як `Uint8Array`, deserialize фіналізує statements); `sqlite.backup(db, path, { rate, progress })` повертає Promise (v23.8.0/v22.16.0) для копіювання файл-у-файл; `stat()`/`resetStats()` лічильники (`fullscanStep`, `sort`, `autoindex`, `vmStep`, `reprepare`, `run`, `filterMiss`, `filterHit`, `memused`) і приклад тесту на full scan; зашиті версії SQLite (3.53.3 у v24.19.0, 3.54.0 у v26.13.0, 3.54.1 на main); діагностичний канал; sessions/changesets; UDF (`function`, `aggregate`, re-entrancy). — [rules/api.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/api.md); [rules/security.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/security.md); [rules/advanced.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/advanced.md); [meta.json](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/meta.json)
- Чого в скілі немає (перевірено прочитаним текстом): жодних порад про PRAGMA (`journal_mode`, `synchronous`, `busy_timeout` значення), транзакційний шаблон `BEGIN IMMEDIATE`/COMMIT/ROLLBACK, міграції, `user_version`, тести, Next.js/Electron, `iterate()` проти `all()`; про `backup()` лише 2 рядки.

**Інші скіли (skills.sh API, 2026-12-07; аудити зі сторінок скілів)**
- `moodler/liz-tracker/node-sqlite-patterns`: 2 установки, Pass/Pass/Pass; текст не читав. — [skills.sh](https://skills.sh/moodler/liz-tracker/node-sqlite-patterns)
- `alicanerdogan/dotfiles/sqlite3-node-integration`: 1 установка; текст не читав (за назвою - пакет sqlite3). — [skills.sh search](https://skills.sh/api/search?q=node%3Asqlite)
- `mizchi/skills/node-sqlite-vec`: 67 установок; розширення векторів. — [skills.sh](https://skills.sh/api/search?q=node-sqlite)
- `0xdarkmatter/claude-mods/sqlite-ops` 126, `pproenca/dot-skills/drizzle-sqlite` 246, `mattpocock/.../better-sqlite3-rebuild` 146 - див. [Скіли та правила для агентів](Скіли%20та%20правила%20для%20агентів.md).
- Нові у видачі за "sqlite", яких не було раніше: `erayack/sqlite-best-practices/sqlite-best-practices` (333-336 установок, Pass/Pass/Pass; текст не читав), `rightnow-ai/openfang/sqlite-expert` (428, Pass/Pass/Pass; текст не читав), `secondsky/claude-skills/bun-sqlite` (553; Bun), `cap-go/capgo-skills/sqlite-to-fast-sql` (778). — [skills.sh search sqlite](https://skills.sh/api/search?q=sqlite)
- `photostructure/node-sqlite` (репо; скіли `review`, `review-staged` по 1 установці) - це репозиторій окремого пакета `@photostructure/sqlite` (не вбудований модуль); не досліджував. — [skills.sh search](https://skills.sh/api/search?q=node-sqlite)

### Inferences
- `jasnell/node-skills/node-sqlite` - єдина точна й безпечна основа; але він не покриває ні PRAGMA, ні транзакції, ні міграції, тож harness має доповнювати власними правилами лише ці теми і не дублювати те, що скіл уже каже (біндинг, tag store, defensive, authorizer, limits, `using`).
- Установок 13 на 2026-12-07 означають, що скіл ледь знайдений; популярність не критерій якості (автор - співавтор ядра Node), але залежність від одного нового репо ризикова: правила можуть застаріти разом із API.

### Gaps
- Не читав `examples/*.mjs` і `node-experimental-check`.
- Не читав SKILL.md `erayack/sqlite-best-practices`, `rightnow-ai/openfang/sqlite-expert`, `moodler/.../node-sqlite-patterns`.
- Не пошукав GitHub code search на `SKILL.md` з `node:sqlite` (API потребує автентифікації для code search).

## 5. Готові правила для агентів (CLAUDE.md, AGENTS.md, Cursor, Copilot)

### Takeaway
Окремого відомого файлу правил з `node:sqlite` я не знайшов; пошуки повернули лише issues/PR-и, що самі переходять на `node:sqlite`.

### Cited Findings
- Пошук GitHub-репо за "node:sqlite" у README/описі (за зірками) повернув лише великі агрегаторні списки (awesome-selfhosted тощо), а не правила для агентів. — [GitHub search](https://api.github.com/search/repositories?q=node:sqlite+in:readme,description&sort=stars)
- Приклади проєктів, що мігрували на `node:sqlite` і описують наслідки: `tldraw/tldraw` PR #11175 (шаблони на `node:sqlite` замість better-sqlite3), `l2beat/l2beat` PR #13249, `RobinNorberg/oh-my-copilot` PR #561 (зняв Node 20, замінив better-sqlite3 на `node:sqlite`, спостерігав ExperimentalWarning на v25.1.0), `khiops/lasterm` issue #893 (бенчмарк і прогалини). Це не правила, але джерело досвіду. — [tldraw PR](https://github.com/tldraw/tldraw/pull/11175); [oh-my-copilot PR](https://github.com/RobinNorberg/oh-my-copilot/pull/561); [lasterm issue](https://github.com/khiops/lasterm/issues/893) (зведення пошуку)
- Cursor/Copilot/AGENTS.md правил про `node:sqlite`: не знайшов. Попередні нотатки також не знайшли SQLite-файлу в awesome-cursorrules.

### Inferences
- Готових агентських правил для `node:sqlite` немає; harness має створити власні.

### Gaps
- Не проведено пошук коду в `AGENTS.md`/`.cursor/rules` на GitHub (потрібна автентифікація API code search); "не знайдено" означає "не знайшов у вебпошуку".

## 6. Практики API `node:sqlite`

### Takeaway
Прямі факти з документації/скілу: безпечні дефолти (FK увімкнені, `defensive`, DQS вимкнено), але `timeout` 0 і немає `pragma()`/`transaction()` - тому PRAGMA і транзакції треба оформити власним тонким кодом. Числа JS біндяться як REAL.

### Cited Findings
- Конструктор: `open` (true), `readOnly` (false), `enableForeignKeyConstraints` (true), `enableDoubleQuotedStringLiterals` (false), `allowExtension` (false), `timeout` (busy timeout, 0 мс; з v24.0.0/v22.16.0), `defensive` (true з v25.5.0/v24.14.0), `limits`; `readBigInts`, `returnArrays`, `allowBareNamedParameters`, `allowUnknownNamedParameters` (v24.4.0/v22.18.0). Підтверджено локально: `foreign_keys`=1, `busy_timeout`=0. — [rules/api.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/api.md); [Node docs v26.14.0](https://nodejs.org/api/sqlite.html)
- `allowExtension` фіксується під час створення; `enableLoadExtension(true)` без `allowExtension` не працює (з попередніх нотаток і api.md). — [rules/api.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/api.md)
- PRAGMA: власного `db.pragma()` немає; виконується через `db.exec('PRAGMA ...')` або `db.prepare('PRAGMA ...').get()` (локально працює: `db.prepare('PRAGMA foreign_keys').get()` -> `{ foreign_keys: 1 }`). Рядки результатів - об'єкти з null-прототипом. — власний запуск; [rules/api.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/api.md)
- Транзакції: `db.isTransaction` (v24.0.0/v22.16.0) обгортає `sqlite3_get_autocommit()`; локально `db.exec('BEGIN IMMEDIATE')` робить `isTransaction` = true, `ROLLBACK` повертає false. Окремого `transaction()` у модулі немає (вбудовані методи Database перелічені в api.md: `exec`, `prepare`, `createTagStore`, `isTransaction`, ... без `transaction`). Готовий патерн: `BEGIN IMMEDIATE` -> `try { ...; COMMIT } catch { ROLLBACK; throw }`; такий самий у `@mark1russell7/sqlite` і `@blackglory/*-migrations` (для запису `BEGIN IMMEDIATE`). — [rules/api.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/api.md); [npm @mark1russell7/sqlite](https://www.npmjs.com/package/@mark1russell7/sqlite); власний запуск
- `createTagStore(maxSize=1000)`: LRU підготовлених statements; тільки теги `all/get/iterate/run`; ключ кешу - буквальний текст шаблону (різні плейсхолдери = різні statements); `?` у шаблоні кидає `ERR_INVALID_ARG_VALUE` на v24.22.3/v26.13.0/main; `size` - getter з v25.5.0/v24.13.1. — [rules/api.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/api.md)
- Statement-опції: `setReadBigInts(enabled)` - лише читання INTEGER як BigInt, запис приймає і number, і BigInt (v22.5.0); `setReturnArrays(enabled)` - `all/get/iterate` повертають масиви (v24.0.0/v22.16.0); `setAllowBareNamedParameters(enabled)` - прив'язка `foo` для `:foo`/`$foo`/`@foo` (за замовчуванням true; префікс у SQL лишається; `$k` і `@k` разом дають виняток). — [Node docs v26.14.0](https://nodejs.org/api/sqlite.html)
- `iterate()` (v23.4.0/v22.13.0) повертає ітератор об'єктів-рядків, порожній ітератор для нуля рядків; `all()` повертає масив. Різницю в пам'яті/продуктивності документація, яку я прочитав, не описує (це моя інтерпретація: ітератор не матеріалізує все). — [Node docs](https://nodejs.org/api/sqlite.html)
- Числа/BigInt: таблиця типів - `bigint` або `boolean` -> INTEGER, `number` -> REAL, `undefined`/`null` -> NULL; INTEGER читається як `number` або `bigint` (налаштовується), за межами безпечного діапазону без `readBigInts` -> `ERR_OUT_OF_RANGE`. Булеві писались як 1/0 з v26.8.0/v24.21.0; до цього кидали `ERR_INVALID_ARG_TYPE` (підтверджено локально на 24.18.1: `bool ERR_INVALID_ARG_TYPE`). `lastInsertRowid`/`changes` - number або bigint. — [Node docs](https://nodejs.org/api/sqlite.html); [rules/api.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/api.md); власний запуск
- `close()`: кидає, якщо БД не відкрита; `ERR_INVALID_STATE` при виклику під час виконання statement (UDF, authorizer, підписник `sqlite.db.query`). `[Symbol.dispose]` на `DatabaseSync` (v23.11.0/v22.15.0, no longer experimental з v24.2.0), повторне закриття - no-op; `StatementSync[Symbol.dispose]`/`close()` з v24.22.0/v26.8.0 (локально на 24.18.1 `statement.close` ще `undefined`, а `DatabaseSync.prototype[Symbol.dispose]` - function). — [Node docs](https://nodejs.org/api/sqlite.html); власний запуск
- `backup()`: у модулі `node:sqlite` експортується функція `backup` (локальний перелік експортів: `DatabaseSync`, `Session`, `StatementSync`, `backup`, `constants`, `default`); за скілом `sqlite.backup(db, path, { rate, progress })` -> Promise (v23.8.0/v22.16.0). У змінах V27/V26: `sqlite: retry busy or locked backup steps` (#66769), `validate backup() source is a Database` (#66797). Розділ документації про `backup()` я не прочитав. — власний запуск; [rules/advanced.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/advanced.md); [CHANGELOG_V27](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V27.md)
- Нове у Node 27 alpha: `statement.columnCount` getter (#67658), `ERR_NO_SQLITE` без підтримки SQLite (#67727), `sqlite: enforce permission model in Database` (#62957), `bind empty ArrayBuffer as empty blob` (#67657). — [CHANGELOG_V27](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V27.md)
- Next.js: у `serverExternalPackages` (оновлено 2026-11-21) автоматично винесені `better-sqlite3`, `sqlite3`, `libsql`, `@libsql/client`; `node:sqlite` у списку немає (це вбудований модуль Node). Сторінка нічого не каже про вбудовані модулі. — [Next.js docs](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverExternalPackages)
- ExperimentalWarning: на локальному Node v24.18.1 під час `import 'node:sqlite'` попередження не виведено (перевірено `--trace-warnings`, порожній вивід). Це суперечить твердженню з нотаток issue lasterm ("24.14.1 - є, 24.21.0 - ні"), але узгоджується з ним як "десь між 24.14.1 і 24.18.1"; джерела пошуку приписують зникнення попередження RC-PR #61262 (merged 2026-02-21, "sqlite: mark as release candidate", у 24.15.0/25.7.0), але документація це прямо не підтверджує, а Node 25.1.0 попередження ще виводив. — власний запуск; [nodejs/node#61262](https://github.com/nodejs/node/pull/61262); [oh-my-copilot PR #561](https://github.com/RobinNorberg/oh-my-copilot/pull/561) (зведення пошуку)
- **Стабільність за версіями (виправлення попередніх нотаток):** коміт "sqlite: mark as stable" (76aaaca9e6, PR #67654, fixes #57445) злито 2026-11-19, він є в CHANGELOG_V27 `27.0.0-alpha.0.2.0` (2026-11-26) серед перших рядків списку змін. У CHANGELOG_V24 і V26 цього коміту немає (тільки RC-коміт `aaf9af1672` з #61262). Тобто Stability 2 (Stable) з'явиться у Node 27, а 24 LTS (v24.23.0), 26 LTS (v26.14.0) лишаються 1.2 RC, 25 теж RC (v25.7.0+, лінія закрита v25.9.0). Node 22 лишається experimental (RC лише з 24.15/25.7). Бекпорт стабільного у 24/26 не знайдено. Додатково: Medium-стаття стверджує "Node.js now has stable built-in SQLite" (єдине вторинне джерело; не підтверджує бекпорти). — [CHANGELOG_V27](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V27.md); [CHANGELOG_V26](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V26.md); [CHANGELOG_V24](https://github.com/nodejs/node/blob/main/doc/changelogs/CHANGELOG_V24.md); [коміт](https://github.com/nodejs/node/commit/76aaaca9e6)
- Перша частина документації v26.14.0 досі каже "Stability: 1.2 - Release candidate", бо це документація гілки 26. — [Node docs v26.14.0](https://nodejs.org/api/sqlite.html)
- Тривалість життя API: DEP0210/DEP0211 (перейменування в v26.11.0): `DatabaseSync`/`StatementSync` застарілі лише в документації, без runtime-попередження; `Database` недоступний на v24 (локально експорти без `Database`). — [rules/api.md](https://github.com/jasnell/node-skills/blob/HEAD/skills/node-sqlite/rules/api.md); власний запуск

### Inferences
- Рекомендований шаблон відкриття для сервера/CLI: `new DatabaseSync(path, { timeout: 5000 })` (власний вибір), потім `PRAGMA journal_mode=WAL`, `PRAGMA synchronous=NORMAL` (якщо допустимо), `PRAGMA foreign_keys=ON` для ясності; `foreign_keys` дефолт 1 у `node:sqlite`, на відміну від багатьох драйверів, тож правило "ввімкни FK" тут необов'язкове, але `busy_timeout` треба ставити (дефолт 0 - миттєвий `SQLITE_BUSY`).
- Мінімальний wrapper транзакції (власний висновок із відсутності `transaction()`): `BEGIN IMMEDIATE` -> fn -> `COMMIT`, у `catch` - `ROLLBACK`, обов'язково перевіряти `db.isTransaction` перед `ROLLBACK`.
- Для Next.js на Node runtime: `serverExternalPackages` для `node:sqlite` не потрібен (вбудований модуль не бандлиться; висновок із того, що список містить лише npm-пакети, не пряме твердження); `edge` runtime не підтримує `node:*` - треба `export const runtime = 'nodejs'` (власні знання, не перевірено в цій сесії). Singleton на `globalThis` у dev (HMR створює нові з'єднання) - загальновідома практика для БД, але джерела для `node:sqlite` я не знайшов.
- `using db = new DatabaseSync(...)` у довгоживучому сервері не підходить (закриє на виході з блоку); корисно в тестах і скриптах.
- Умовно "ExperimentalWarning": harness може вимагати `engines.node >= 24.15`, щоб уникнути шуму, і не глушити `--disable-warning=ExperimentalWarning` глобально.

### Gaps
- Розділ `backup()` документації (поза 100 тис. символів завантаженого тексту) не прочитано; опцій і поведінки `rate`/`progress` не перевірено.
- Не знайдено первинного джерела, у якому саме 24.x зникає ExperimentalWarning (лише локальний запуск 24.18.1 без попередження і RC-PR).
- Не знайдено документації/прикладу singleton на `globalThis` саме для `node:sqlite` і підтвердження `runtime = 'nodejs'` у Next 16 docs.
- Продуктивність `iterate()` проти `all()` не виміряно.

## 7. Тестування vitest з `node:sqlite`

### Takeaway
`node:sqlite` у vitest має відомі збої, бо це builtin лише з префіксом `node:`: помилка залежить від середовища (jsdom) і версії vitest. Найпростіший обхід - `// @vitest-environment node` для тестів з БД.

### Cited Findings
- `vitest` latest 5.1.2 (2026-11-25), ~204 млн завантажень/тиждень. — [npm vitest](https://www.npmjs.com/package/vitest)
- Відомі збої (зведення пошуку з кількох PR/issues): (a) під Vitest 4 з `environment: "jsdom"` Vite клієнтське середовище не екстернує `node:sqlite` ("Cannot bundle built-in module"); (b) у Vitest 4.1.x подвійний префікс `node:node:sqlite` (виправлено в vitest-dev/vitest#10767, злито 2026-07-17 на main; у якій релізній версії - не з'ясовано; vitest 4.1.11 ще мав помилку за issue vite-plus#3369); (c) на Node 22 (до 22.20) `node:sqlite` відсутній у `module.builtinModules`, на 24 працює. — [vite-plus#3369](https://github.com/voidzero-dev/vite-plus/issues/3369); [vitest PR #10767](https://github.com/vitest-dev/vitest/pull/10767); [agent-eve PR #580](https://github.com/ricardoblackskye/agent-eve/pull/580)
- Обхід: `// @vitest-environment node` у файлі або `test.projects` з окремим node-проєктом для серверних тестів; або `process.getBuiltinModule("node:sqlite")` у рантаймі; `module.isBuiltin('node:sqlite')` істинне на 22.23.1 і 24.19.0. — [agent-eve PR #580](https://github.com/ricardoblackskye/agent-eve/pull/580); [luminap PR #77](https://github.com/joynagassi-cyber/luminap/pull/77) (зведення пошуку)

### Inferences
- Під harness (vitest 5.1.2, Node 24+) проблему (b), ймовірно, виправлено, але я не перевіряв vitest 5 з `node:sqlite` напряму; тест-приклад варто додати в harness і запустити.
- Для тестів із БД правило: `environment: 'node'` для серверних тестів, окрема `:memory:` на тест.

### Gaps
- Не перевірено, у якому релізі vitest виправлено #10767.
- Не запускав vitest 5 з `node:sqlite` локально.

## 8. Зведення "чи варто впроваджувати" (для harness)

| Елемент | Версія / дата | Популярність | Вердикт |
|---|---|---|---|
| `@types/node` | 26.6.11 (2026-11-26); 24.19.4 | 721 млн/тиж | Так, версія ≥ 24.x, вирівняна з `engines` |
| `jasnell/node-skills/node-sqlite` | репо pushed 2026-11-16 | 13 установок, 94 зірки, Pass x3 | Так як основа правил; доповнювати PRAGMA/транзакціями/міграціями |
| `oxlint-plugin-sqlite-security` | 2.0.5, 2026-11-26 | 107/тиж | Умовно: спершу перевірити на `node:sqlite`; oxlint JS plugins alpha |
| `eslint-plugin-sqlite-security` | 2.0.5, 2026-11-26 | 1 286/тиж | Умовно, для Next.js (ESLint), те саме застереження |
| `eslint-plugin-secure-coding` / `oxlint-plugin-secure-coding` | 6.5.14, 2026-12-07 | 7 118 / 826 | Опційно, загальне `no-sql-injection` |
| `eslint-plugin-sqlite` | 1.6.1, 2026-01-04 | 388/тиж | Ні (лише better-sqlite3) |
| `eslint-plugin-security-node` | 1.1.4, 2024-01-03 | 69 479/тиж | Ні (3 роки без релізів, правило під mysql-стиль) |
| `eslint-plugin-sql` | 3.4.1, 2026-01-12 | 266 тис./тиж | Ні для plain SQL (теговані `sql`-шаблони) |
| `@ts-safeql/eslint-plugin` | 5.4.5 | 86,7 тис./тиж | Ні (лише PostgreSQL) |
| `@mark1russell7/sqlite` | 0.8.1, 2026-12-07 | 52 тис./тиж (підозріло) | Ні як залежність; джерело ідей (PRAGMA, міграції) |
| `@ku6epxboctuk/sqlite-up` | 0.6.1, 2026-10-17 | 11/тиж | Ні |
| `@gordonb/sqlite-migrate` (JSR) | 0.1.0 | невідомо | Ні (ідея: user_version) |
| `umzug` | 3.8.3, 2026-05-01 | 3,48 млн/тиж | Умовно, потрібен власний storage |
| vitest | 5.1.2, 2026-11-25 | 204 млн/тиж | Так; `@vitest-environment node` для БД-тестів |

### Inferences
- Одиночні/нові пакети (`@mark1russell7/sqlite`, `sqlite-up`) і самозвітні лінтери не варті жорсткої залежності в harness: підстава - вік, популярність, одноосібні автори; рішення за користувачем.
- Надійні первинні факти: Node changelogs, `nodejs.org/api/sqlite.html`, `skills/node-sqlite` (джерело - співавтор ядра, звіряно з кодом Node; але це одне джерело для частини "поведінка різних патчів 24.x").

### Gaps
- Єдине джерело для багатьох версійних дат (особливо 24.21/24.22) - `rules/api.md` скіла jasnell; я їх звіряв лише частково з CHANGELOG (24.x списки змін не читав).

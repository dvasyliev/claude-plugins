# SQLite у Node.js та Electron (станом на грудень 2026)

Примітка щодо джерел: усі факти нижче взяті з результатів пошуку та сторінок, відкритих 2026-12-07. Прямо відкриті первинні сторінки: документація `node:sqlite` (v26.14.0), реліз-сторінка better-sqlite3, коміт nodejs/node, sqlite.org (ALTER TABLE). Решта походить зі зведень пошуку (GitHub-issues, блоги, npm-сторінки); такі місця позначено як вторинні.

## 1. `node:sqlite`: статус, API, продуктивність, чого бракує

### Takeaway
`node:sqlite` у документації Node 26 має Stability 1.2 (release candidate), працює без прапорця (з 22.13.0 / 23.4.0), синхронний, з `defensive` за замовчуванням. Коміт "sqlite: mark as stable" (Stability 2) існує, але в якому релізі він вийде, не підтверджено. Для нових проєктів на Node 24+/Electron 40+ це придатний варіант, але з відомими прогалинами (немає `pragma()`/`transaction()`, інші дефолти).

### Cited Findings
- Додано у v22.5.0. У v23.4.0 і v22.13.0 прибрано `--experimental-sqlite`, але модуль лишався experimental. У v25.7.0 став release candidate (Stability 1.2). Імпорт лише зі схемою `node:`. — [Node.js v26.14.0 docs: sqlite](https://nodejs.org/api/sqlite.html)
- Інше джерело (issue у стороннього проєкту, вторинне) стверджує, що RC і у v24.15.0, і що на 26.13 все ще RC. — [khiops/lasterm#893](https://github.com/khiops/lasterm/issues/893); пошукове зведення також називає v24.15.0
- Коміт "sqlite: mark as stable" (PR nodejs/node#67654, fixes #57445) змінює Stability 1.2 на 2 (Stable) і прибирає "experimental" з опису `--no-experimental-sqlite`. У змінах стоїть плейсхолдер REPLACEME, тобто версію ще не призначено; чи це семвер-мажор чи бекпорт, сторінка не каже. — [nodejs/node@76aaaca](https://github.com/nodejs/node/commit/76aaaca9e6)
- ExperimentalWarning: джерела розходяться. Одне: на Node 24.14.1 попередження є, на 24.21.0 немає. Інше: 26.7.0 більше не попереджає, на 22 і 24 ще так. Третє: на Node 24.11 попередження виводиться у stderr. Єдиного підтвердженого номера версії немає. — [khiops/lasterm#893](https://github.com/khiops/lasterm/issues/893); [підсумок пошуку по warning](https://github.com/khiops/lasterm/issues/893) (суперечливі вторинні дані); [issue agent-hive#496](https://github.com/dennys-bd/agent-hive/issues/496)
- Вимкнути попередження: `--disable-warning=ExperimentalWarning` (Node >= 21.3) глушить усі experimental-попередження; вужчий варіант — фільтр `process.on('warning')`, встановлений до першого імпорту `node:sqlite`. — зведення пошуку (вторинне), за [agent-hive#496](https://github.com/dennys-bd/agent-hive/issues/496)
- Клас називається `Database`; `DatabaseSync` і `StatementSync` лишаються як застарілі аліаси (DEP0210, DEP0211; у 26.11.0). — [Node.js v26.14.0 docs](https://nodejs.org/api/sqlite.html)
- Опції конструктора: `open`, `readOnly`, `enableForeignKeyConstraints` (за замовч. `true`), `enableDoubleQuotedStringLiterals` (false), `allowExtension` (false), `timeout` (busy timeout, за замовч. 0; з v24.0.0/v22.16.0), `readBigInts`, `returnArrays`, `allowBareNamedParameters`, `allowUnknownNamedParameters`, `defensive` (true), `limits`. — [Node docs](https://nodejs.org/api/sqlite.html)
- `defensive`: опція з v25.1.0/v24.12.0, увімкнена за замовчуванням з v25.5.0/v24.14.0; вимикає SQL-можливості, що можуть навмисно зіпсувати файл БД. — [Node docs](https://nodejs.org/api/sqlite.html)
- Розширення: `loadExtension` / `enableLoadExtension` з v23.5.0/v22.13.0, потребують `allowExtension: true`; якщо створено з `false`, вмикати пізніше не можна. — [Node docs](https://nodejs.org/api/sqlite.html)
- Tag store: `db.createTagStore([maxSize])` з v24.9.0 (за замовч. 1000 записів), методи `all/get/iterate/run/clear`; `${value}` біндиться як параметр, не інтерполюється. Приклад: ``sql.get`SELECT * FROM users WHERE name = ${name}` ``. — [Node docs](https://nodejs.org/api/sqlite.html)
- Sessions/changesets: `createSession`, `applyChangeset` з v23.3.0/v22.12.0. — [Node docs](https://nodejs.org/api/sqlite.html)
- Інше: `aggregate` (v24.0.0/v22.16.0), `function` (v23.5.0/v22.13.0), `setAuthorizer` (v24.10.0), `limits` (v25.8.0), `serialize`/`deserialize` (v26.1.0), `createModule` для віртуальних таблиць (v26.11.0), `statement.close()` і `[Symbol.dispose]` (v26.8.0), `undefined` біндиться як NULL (v26.10.0), булеві та ArrayBuffer (v26.8.0). — [Node docs](https://nodejs.org/api/sqlite.html)
- Async API відсутнє: усі API синхронні (за текстом сторінки). — [Node docs](https://nodejs.org/api/sqlite.html)
- Обмеження типів: число завжди пишеться як REAL (для INTEGER потрібен BigInt); INTEGER поза безпечним діапазоном кидає `ERR_OUT_OF_RANGE`, якщо не ввімкнено `readBigInts`; у колбеках (authorizer, UDF) `prepare()`/`exec()` на тому ж з'єднанні кидає `ERR_INVALID_STATE`. — [Node docs](https://nodejs.org/api/sqlite.html)
- Сторінка docs обрізана на розділі `backup()`; у вторинному issue сказано, що `backup()` є лише як функція модуля (async), не метод `Database`. — [khiops/lasterm#893](https://github.com/khiops/lasterm/issues/893)
- Нестабільність API в RC: `sqlTagStore.size` змінився з методу на getter у патчі 24.13.1; перейменування `DatabaseSync` на `Database` у 26.11. — [khiops/lasterm#893](https://github.com/khiops/lasterm/issues/893)
- Бенчмарк одного проєкту (вторинне, Linux/Windows, better-sqlite3 12.11.1): вставки практично однакові (6752 проти 6755 ops/s); широкі читання повільніші в `node:sqlite` (0.142 мс проти 0.087 мс); GC-тест 0.384 проти 0.219 мс. — [khiops/lasterm#893](https://github.com/khiops/lasterm/issues/893)
- Чого бракує порівняно з better-sqlite3 (там же): немає `pragma()` і `transaction()` (потрібен власний хелпер), немає деяких compile-time опцій (`ENABLE_STAT4`, `FTS4`, `SOUNDEX` тощо); різні дефолти: busy timeout 0 проти 5000, `cache_size` -2000 проти -16000, WAL `synchronous` FULL проти NORMAL. Відсутній параметр тихо біндиться як NULL. — [khiops/lasterm#893](https://github.com/khiops/lasterm/issues/893)
- Типи: TS2307 виникає з `@types/node` 20.x; у 22.x і 24.x декларації є. — зведення пошуку (вторинне) за [ChatOverflow](https://chatoverflow.dev/n/node-sqlite-runs-on-node-22-unflagged-typings-need-types-node-22-d970a1c0cdea)

### Inferences
- Для rule-файлу гарантовано стабільне лише те, що є в усіх LTS: Node 22 лишається experimental, тож порада "використовуй `node:sqlite`" має вимагати Node >= 24 (і `engines`), а для Node 22 краще better-sqlite3.
- Оскільки API ще змінювався в RC (перейменування, `size`), варто фіксувати мінорну версію Node/Electron і не покладатися на нові методи (`createModule`, `serialize`) без перевірки `engines`.
- Правило "завжди ставити явні PRAGMA (`busy_timeout`, `journal_mode=WAL`, `synchronous`, `foreign_keys`)" виправдане різними дефолтами між драйверами.

### Gaps
- Не знайдено підтвердженого номера релізу, де `node:sqlite` стане Stable (PR #67654, версію не призначено).
- Не знайдено первинного джерела, у якому версії зникає ExperimentalWarning; не відкрито changelog-и Node 22/24/25 по версіях.
- Розділ `backup()` документації не прочитано (обрізано); не перевірено, чи є `backup` методом.
- Бенчмарків від Node.js чи незалежних авторів, окрім одного issue, не знайдено.

## 2. better-sqlite3, нативна збірка, Electron, pnpm, альтернативи

### Takeaway
better-sqlite3 активно підтримується: 13.2.0 (14 листопада 2026), з 13.0.0 (21 липня 2026) перейшов на N-API і постачає готові бінарники всередині пакета, тож для Electron більше не потрібен `@electron/rebuild`. На pnpm 10/11 потрібно явно дозволити збірку (`allowBuilds`). `sqlite3` (node-sqlite3) deprecated.

### Cited Findings
- Версії: 13.2.0 (14 лис: визначення musl через `/proc/self/maps`, локально зібрані бінарники вантажаться раніше за prebuilt, `unsafeMode()` кидає на закритій БД); 13.1.1 (11 лис: SQLite 3.54.1); 13.1.0 (11 лис, позначений як непридатний через збій Windows Arm64, лишатись на 13.0.3); 13.0.0 (21 лип: перша версія на N-API, прибрано залежність `prebuild-install`, бінарники в пакеті, додано `db.explain()` та `preparedStatement.toString()`); 12.12.0 (15 лип: SQLite 3.53.3, для Electron 43 Linux потрібен glibc >= 2.41). Сторінка показує лише день і місяць; рік 2026 виведено з npm-сторінки ("13.2.0, 23 дні тому"). — [WiseLibs/better-sqlite3 releases](https://github.com/WiseLibs/better-sqlite3/releases); [npm](https://www.npmjs.com/package/better-sqlite3)
- Prebuild для Node 24: усі 12.1.0+ мають їх (darwin-arm64/x64, win32-x64, linux-x64); v11.10.0 без prebuild для Node 24 (ABI 137), компілюється через node-gyp. 12.10.0 (12 травня 2026) прибрав prebuild для Node 20 і 23 (EOL). v12.0.0 відкинув Node 18 та Electron 26-28. — зведення пошуку (вторинне, на основі release notes) [releasealert.dev](https://releasealert.dev/github/WiseLibs/better-sqlite3)
- Electron з better-sqlite3 13+: N-API prebuild вантажиться в будь-якому Electron, без `electron-rebuild`. Практичний конфіг з прикладів (вторинне): `"asarUnpack": ["node_modules/better-sqlite3/prebuilds/*.node"]` + `"npmRebuild": false`; зібраний локально `build/Release` має пріоритет над prebuild. — [ethanmick/opulent](https://github.com/ethanmick/opulent); [rome-os/rome#1210](https://github.com/rome-os/rome/pull/1210)
- До v13 (ABI-прив'язаний): `@electron/rebuild -f -w better-sqlite3` у postinstall, `npmRebuild: true`, `asarUnpack: ["**/node_modules/better-sqlite3/**"]`; нативний `.node` не може лежати в asar. У pnpm-монорепо electron-builder і `@electron/rebuild` ламаються на симлінкованому `node_modules`; обхід: `pnpm deploy` для production-залежностей. — [priperfin#34](https://github.com/jimartincorral/priperfin/pull/34); [kermanych#80](https://github.com/Oleksiyukraine/kermanych/pull/80) (вторинне)
- pnpm 11 видалив `onlyBuiltDependencies`, `neverBuiltDependencies`, `ignoredBuiltDependencies`; залишився `allowBuilds` (map ім'я->bool) у `pnpm-workspace.yaml`; не оголошений пакет із postinstall тепер жорстка помилка `ERR_PNPM_IGNORED_BUILDS`; поле `pnpm` у package.json не читається. Приклад: `allowBuilds: { better-sqlite3: true }`. Команди: `pnpm ignored-builds`, `pnpm approve-builds`. — [pnpm 11.0](https://pnpm.io/blog/releases/11.0)
- З якої версії pnpm 10 працює `allowBuilds`: суперечливо (10.26.0 за одним джерелом, 10.31+ за іншим); `onlyBuiltDependencies` читає pnpm 10.0-10.30. Для сумісності порадили тримати обидва ключі. — [mksglu/context-mode#1257](https://github.com/mksglu/context-mode/issues/1257); [pnpm 11 discussion](https://github.com/orgs/pnpm/discussions/11377)
- Старий node-gyp у pnpm 9.0.0 не знаходив тулчейн; потрібен pnpm з node-gyp 11+. — [priperfin#34](https://github.com/jimartincorral/priperfin/pull/34)
- Worker threads: v13.0.2 виправив аборти процесу від зупинених worker-потоків (13.0.1 виправив прийом plain-об'єктів з інших realm, напр. Jest). — [better-sqlite3 releases](https://github.com/WiseLibs/better-sqlite3/releases)
- `sqlite3` (TryGhost/node-sqlite3): README позначено [DEPRECATED], репозиторій unmaintained; остання версія 6.0.1 (12 березня 2026). — [npm sqlite3](https://www.npmjs.com/package/sqlite3) (через зведення пошуку)
- Завантаження на тиждень (вторинне, лютий 2026, PkgPulse): better-sqlite3 ~3M, libsql ~1M, sql.js ~500K. — [PkgPulse](https://www.pkgpulse.com/guides/better-sqlite3-vs-libsql-vs-sql-js-sqlite-nodejs-2026)
- Браузер: офіційний `@sqlite.org/sqlite-wasm` (підтримує сам SQLite, OPFS вбудований). VFS `opfs` вимагає заголовків COOP/COEP (SharedArrayBuffer); `opfs-sahpool` (з SQLite 3.43.0) без заголовків, але ексклюзивний (друга вкладка не відкриє БД). wa-sqlite: `OPFSCoopSyncVFS` без COOP/COEP, кілька з'єднань, рекомендований загальний вибір з 2025; `OPFSWriteAheadVFS` з квітня 2026. sql.js не має OPFS-персистентності (дамп в IndexedDB). — [sqlite.org/wasm persistence](https://sqlite.org/wasm/doc/trunk/persistence.md); [PowerSync, травень 2026](https://powersync.com/blog/sqlite-persistence-on-the-web); [npm @sqlite.org/sqlite-wasm](https://www.npmjs.com/package/@sqlite.org/sqlite-wasm)

### Inferences
- Для Electron на better-sqlite3 >= 13 правило має вимагати `npmRebuild: false` + `asarUnpack` для `prebuilds/*.node` і забороняти `@electron/rebuild` для цього пакета; для < 13 протилежне. Простіше вимагати `^13`.
- Хук-перевірка "pnpm-workspace.yaml містить `allowBuilds.better-sqlite3`" корисна для pnpm 10.31+/11; для старіших потрібен `onlyBuiltDependencies`.
- `sqlite3` варто явно забороняти для нових проєктів лінтер-правилом/рекомендацією.

### Gaps
- Не перевірено стан `@libsql/client` / libSQL (чи deprecated на користь `@tursodatabase/database`); у результатах про це нічого надійного. Єдина згадка: пакет `@tursodatabase/vercel-experimental` (4 лютого 2026) і те, що Drizzle Kit згадує `@tursodatabase/database`.
- Не знайдено первинних завантажень sqlite3 і актуальних цифр better-sqlite3/libsql на грудень 2026.
- `bun:sqlite` не досліджувався (лише контекст).
- Офіційну документацію Electron/`@electron/rebuild` не відкривали; рекомендації з asar взято з вторинних репозиторіїв.

## 3. Query builders / ORM

### Takeaway
За даними вторинних джерел Drizzle зараз найпопулярніший (19.04M проти Prisma 14.79M на 8 вересня 2026) і має драйвер для `node:sqlite` лише в v1-бета-лінії; стабільна гілка 0.45.4. Prisma 7 вимагає driver adapter (для SQLite `@prisma/adapter-better-sqlite3`). Kysely не має офіційного `node:sqlite` діалекту.

### Cited Findings
- Drizzle: драйвер `drizzle-orm/node-sqlite` додано у v1.0.0-beta.17; drizzle-kit у v1.0.0-beta.18 вміє працювати з `node:sqlite` (міграції, Studio), закривши issue #5471. Остання стабільна 0.45.4 (8 жовтня 2026); 1.0.0-rc.5 (21 жовтня 2026) ще release candidate. — [Drizzle v1.0.0-rc.4 notes](https://orm.drizzle.team/docs/latest-releases/drizzle-orm-v1rc4); [issue #5471](https://github.com/drizzle-team/drizzle-orm/issues/5471); [beta.18](https://newreleases.io/project/github/drizzle-team/drizzle-orm/release/v1.0.0-beta.18)
- Community PR #4346 (`drizzle-orm/node-sqlite`) за травневим коментарем не був злитий; робочим джерелом вважати офіційні beta.17/18. — [PR #4346](https://github.com/drizzle-team/drizzle-orm/pull/4346)
- Завантаження/тиждень (вторинне, розбіжні): npmtrends (без дати) drizzle-orm 30.9M, kysely 22.5M, prisma 21.9M; 8 вер 2026 Prisma 14.79M, Drizzle 19.04M ("Drizzle обігнав Prisma в липні 2026"); 12-18 жовтня drizzle 18.34M, prisma 11.69M. Одне джерело (квітень) дає набагато менші цифри; npm-лічильники роздуті CI і транзитивними залежностями. — [npmtrends](https://npmtrends.com/drizzle-orm-vs-kysely-vs-prisma); [tech-insider](https://tech-insider.org/prisma-vs-drizzle-vs-typeorm-2026/)
- Prisma 7: кожна БД потребує driver adapter; для SQLite `@prisma/adapter-better-sqlite3` (`new PrismaBetterSqlite3({ url: "file:./prisma/dev.db" })`); генератор `prisma-client` (Rust-free), `prisma-client-js` deprecated, потрібен custom `output`. TypedSQL не працює з better-sqlite3 адаптером, потрібен `@prisma/adapter-libsql`. На pnpm 10+ треба схвалити збірку better-sqlite3. — [Prisma v7 SQLite docs](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/sqlite); [Upgrade to Prisma 7](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7)
- Kysely: core SQLite-діалект під better-sqlite3; офіційного `node:sqlite` діалекту немає, є community (`kysely-node-native-sqlite`, `nikeee/kysely-sqlite`) або власний тонкий (`todokr/doctrine`, обгортка синхронного `DatabaseSync` у async-драйвер). Migrator: у 0.28.x імпорт з `kysely`; у 0.29 переїхав у `kysely/migration` (зламав `@better-auth/kysely-adapter@1.6.12`; обхід: прив'язати `^0.28`). — [Kysely dialects](https://www.kysely.dev/docs/dialects); [nikeee/kysely-sqlite](https://github.com/nikeee/kysely-sqlite); [better-auth#9810](https://github.com/better-auth/better-auth/issues/9810)

### Inferences
- Розумні дефолти (за зібраними даними, не з єдиного джерела): CLI/сервер, що хочуть мінімум залежностей: better-sqlite3 (або `node:sqlite` на Node 24+) + Drizzle або Kysely; Electron: better-sqlite3 + Drizzle (drizzle-kit для міграцій), оскільки `node:sqlite`-драйвер Drizzle ще бета. Prisma для Electron має сенс лише якщо вже використовується (генерований клієнт, адаптер і нативний модуль усе одно потрібні).
- Drizzle v1 ще RC: у правилі зафіксувати "стабільна 0.45.x, 1.0 у RC, перевіряти перед вибором".

### Gaps
- TypeORM і MikroORM не досліджено (немає даних).
- Не перевірено ні drizzle-kit міграції на `node:sqlite` у стабільній гілці, ні ефективність Drizzle v1 поза RC.
- Немає первинного джерела завантажень (npm API не відкривався).

## 4. Міграції та обмеження ALTER TABLE

### Takeaway
SQLite підтримує RENAME, ADD/DROP COLUMN і з 3.53.0 (2026-04-09) SET/DROP NOT NULL; інші зміни схеми роблять 12-кроковою перебудовою таблиці. Drizzle-kit, Kysely Migrator, Prisma migrate можуть генерувати/запускати міграції; ручний варіант на `PRAGMA user_version`.

### Cited Findings
- Підтримувані операції: RENAME TO, RENAME COLUMN, ADD COLUMN (без PRIMARY KEY/UNIQUE, NOT NULL тільки з non-NULL default, не STORED generated), DROP COLUMN (не можна для ключів, indexed, у CHECK/FK, використаних тригером/в'ю), ALTER COLUMN SET/DROP NOT NULL (з 3.53.0, 2026-04-09). — [sqlite.org/lang_altertable](https://www.sqlite.org/lang_altertable.html)
- Версії з історії SQLite, не зі сторінки: RENAME COLUMN 3.25.0 (2018-09-15), DROP COLUMN 3.35.0 (2021-03-12) (власні знання, не перевірено в цій сесії).
- 12 кроків: `PRAGMA foreign_keys=OFF`; `BEGIN`; зберегти sql індексів/тригерів/в'ю з `sqlite_schema`; `CREATE TABLE new_X`; `INSERT INTO new_X SELECT ... FROM X`; `DROP TABLE X`; `ALTER TABLE new_X RENAME TO X`; перестворити індекси/тригери/в'ю; перестворити зачеплені в'ю; `PRAGMA foreign_key_check`; `COMMIT`; `PRAGMA foreign_keys=ON`. Не перейменовувати стару таблицю перед створенням нової. Альтернатива через `writable_schema` ризикує пошкодити БД. — [sqlite.org/lang_altertable](https://www.sqlite.org/lang_altertable.html)
- Drizzle Kit: міграції і Studio для node:sqlite у v1-бета; Kysely: `Migrator` + `FileMigrationProvider`; Prisma: migrate. — джерела з розділу 3.

### Inferences
- `PRAGMA foreign_keys` не змінюється всередині транзакції, тому крок 1 мусить бути до `BEGIN`; міграційний рантайм має вміти виконати такий файл поза транзакційною обгорткою (перевірити для обраного інструмента). Це логічний висновок із тексту кроків, не прямо процитоване.
- Ручний мінімум: `PRAGMA user_version` + пронумеровані SQL-файли; не підтверджено окремим джерелом у цій сесії.

### Gaps
- Не перевірено, як drizzle-kit і Prisma обробляють 12-кроковий сценарій (чи генерують перебудову автоматично).
- `PRAGMA user_version` документація не відкривалась.

## 5. Електрон: розташування БД, процеси, оновлення

### Takeaway
БД лежить у `app.getPath('userData')`, доступ лише з main-процесу, renderer ходить через IPC, нативний `.node` поза asar. `node:sqlite` працює в main починаючи з Electron, що несе Node >= 22.13/24.

### Cited Findings
- Версії Node в Electron: 40.0.0 (13 січня 2026) Node 24.11.1; 41 (10 березня) 24.14.0; 42 (7 травня) 24.15.0; 43 (2 липня) 24.17.0; 44 (25 серпня) 24.18.1; 45 (21 жовтня) 24.22.0; Electron 39 і раніше Node 22 (39.4.0: Node 22.22.0). Поточні стабільні 45.6.1, 44.12.1, 43.9.1 (усі з Node 24.23.0). Prerelease 46.0.0-alpha.16 з Node 26.14.0; стабільний 46 за графіком 5 січня 2027 (Node ~26.13.1, оцінка). — [releases.electronjs.org](https://releases.electronjs.org/); [schedule](https://releases.electronjs.org/schedule)
- `node:sqlite` у main-процесі Electron 44.9.3 (Node 24.22.0, SQLite 3.53.4) працює без прапорця, CJS і ESM, Linux x64 / macOS arm64; не перевірено у підписаній зібраній програмі. Електрон 39 (Node 22.20) має `node:sqlite`; під `ELECTRON_RUN_AS_NODE=1` перевірено на 35.5.1 і 39.8.8. — [rome-os/rome#1633](https://github.com/rome-os/rome/issues/1633) та [corn-bot#34](https://github.com/xingyingyuzhui/corn-bot/pull/34) (вторинне, окремі issue)
- Claim "без ExperimentalWarning в Electron 44" суперечить повідомленню про попередження на Node 24.11 (див. розділ 1).
- Міграція Electron 33 -> 44 з better-sqlite3 на `node:sqlite` описує, що після переходу rebuild не потрібен. — [raawaa/kewutong#68](https://github.com/raawaa/kewutong/issues/68)
- Практика: БД у `app.getPath('userData')` (також бекапи/логи), БД у main, renderer через IPC. — [ethanmick/opulent](https://github.com/ethanmick/opulent); [priperfin#34](https://github.com/jimartincorral/priperfin/pull/34); `electron-vite` — [Distribution](https://electron-vite.org/guide/distribution)

### Inferences
- Бекап: враховуючи, що `node:sqlite` має `backup()` як модульну async-функцію (див. розділ 1), а better-sqlite3 має `.backup()` (власні знання, не перевірено), у правилі краще вимагати бекап перед міграцією через `VACUUM INTO` або backup API, а не копіювання файлу при відкритому WAL (власний висновок, джерел не знайдено).
- Міграції при оновленні програми: запускати синхронно в main до створення вікон, з бекапом перед ними і відмовою запуску при помилці (власний висновок).

### Gaps
- Офіційні документи Electron про `userData`, безпеку IPC, asar не відкривались; їх треба підтвердити.
- Немає підтвердження, що `node:sqlite` працює у підписаній/пакованій програмі.
- Не знайдено первинних практик щодо бекапу БД під час оновлень.

## 6. Next.js / serverless

### Takeaway
Локальний файл SQLite не зберігається на Vercel (функції stateless, ефемерні); варіанти: Turso/libSQL по HTTP, Cloudflare D1 (через Worker binding) або self-hosted з постійним диском.

### Cited Findings
- Файл на файловій системі Vercel/Netlify/Lambda зникає після виконання функції: тиха втрата даних. Допустимо лише read-only БД, вбудована в деплой. — [stackcompat](https://www.stackcompat.dev/sqlite-with-vercel/); [opsily](https://opsily.com/blog/sqlite-does-not-persist-on-serverless-hosting) (вторинні)
- Turso/libSQL: `file:local.db` локально, `libsql://...turso.io` на проді; embedded replicas не працюють на serverless; `@libsql/client/web` (HTTP) на Edge, `@libsql/client` (WebSocket) на Node; `@tursodatabase/vercel-experimental` (4 лютого 2026) для partial sync. — [stacknotice](https://stacknotice.com/blog/turso-sqlite-nextjs-2026) (вторинне)
- D1: SQLite у Cloudflare, доступ через binding у Worker; Workers Free, потім $5/міс. — [codenote.net](https://codenote.net/en/posts/vercel-nextjs-embedded-database-prototyping/) (вторинне)
- Для self-hosted (контейнери Railway/Render) локальний SQLite з постійним томом — альтернатива. — [stackcompat](https://www.stackcompat.dev/sqlite-with-vercel/)

### Inferences
- Для правила Next.js: якщо є `vercel.json`/деплой на Vercel і better-sqlite3/`node:sqlite` з файлом, це має бути попередження; на Next.js self-hosted (Docker/VPS) файл SQLite допустимий за умови тому з постійним диском і одного інстансу (власний висновок).

### Gaps
- Тарифи/ліміти Turso та D1 не перевірено; усі джерела вторинні (блоги), первинної документації Vercel не відкривали.

## 7. Лінтери та статичні перевірки

### Takeaway
`@ts-safeql/eslint-plugin` лише PostgreSQL. Для SQLite є `eslint-plugin-sqlite` (merceyz), що працює лише з better-sqlite3 і малопопулярний (2 зірки); sqlc-плагін для TypeScript із SQLite бета і фактично заброшений. Жодного перевіреного oxlint-правила проти SQL-ін'єкцій.

### Cited Findings
- SafeQL (`@ts-safeql/eslint-plugin` 5.4.2): валідує/генерує типи для PostgreSQL, вимагає `libpg-query` і `postgres://` URL; згадок SQLite немає. — [SafeQL release 5.4.2](https://github.com/ts-safeql/safeql/releases/tag/%40ts-safeql/eslint-plugin%405.4.2); [Getting started](https://safeql.dev/guide/getting-started.html)
- `eslint-plugin-sqlite` (merceyz): правила `valid-query` (SQLite має змогу підготувати запит), `typed-input`, `typed-result`, `parameter-prefix`; працює "when using better-sqlite3"; приклади flat config; MIT; Rust/WASM всередині; 81 коміт, 2 зірки, релізів на GitHub не показано; npm версія 1.6.1. Підтримку `node:sqlite` не згадано. — [merceyz/eslint-plugin-sqlite](https://github.com/merceyz/eslint-plugin-sqlite); [unpkg 1.6.1](https://app.unpkg.com/eslint-plugin-sqlite@1.6.1)
- `eslint-plugin-security-node` має `detect-sql-injection`; чи є це правило в `eslint-plugin-security`, не показано. — [cherniavskii/eslint-plugin-security-node](https://github.com/cherniavskii/eslint-plugin-security-node)
- `eslint-plugin-postgresql-security` (`no-unsafe-query`, CWE-89) і порт `oxlint-plugin-postgresql-security` — лише node-postgres; автор самих статей є автором плагіна (самозвіт). — [npm](https://www.npmjs.com/package/eslint-plugin-postgresql-security); [DEV post](https://dev.to/ofri-peretz/three-sql-injection-patterns-that-still-ship-in-nodejs-and-the-linter-that-catches-them-onb)
- Генерація: офіційний `sqlc-gen-typescript` має бета-підтримку SQLite через better-sqlite3 і виглядає непідтримуваним; stable docs sqlc 1.31.1 показують SQLite для TypeScript як "Not implemented"; форки: `reload/sqlc-gen-typescript` (v0.2.0, ранній доступ), `bonakodo/sqlc-gen-typescript-native` (better-sqlite3, Node/Bun/Deno), `kellen-miller` (prerelease). — [sqlc language support](https://docs.sqlc.dev/en/stable/reference/language-support.html); [reload fork](https://github.com/reload/sqlc-gen-typescript); [bonakodo](https://github.com/bonakodo/sqlc-gen-typescript-native)

### Inferences
- Надійної "перевірки запитів проти схеми" для SQLite в TS немає; найдешевше рішення: ORM/query builder з типізованою схемою (Drizzle/Kysely) + тести на реальній БД. `eslint-plugin-sqlite` можна згадати як опціональний лише для better-sqlite3 з ESLint (у harness ESLint лише для Next.js; oxlint-сумісність не перевірено).
- Проти SQL-ін'єкцій без готового oxlint-правила лишається рядок у rule-файлі (параметри `?`/`$name`, tagged template через `createTagStore`) і, можливо, перевірка regex у хуку.

### Gaps
- Не перевірено `eslint-plugin-sql`, kysely-codegen, sqlx-ts, sqlfluff для SQLite (пошук по sqlfluff нічого не дав), вбудованих правил oxlint.
- Не знайдено, чи `eslint-plugin-security` має SQL-правила; чи працює `eslint-plugin-sqlite` у JS-плагінах oxlint.
- Невідомо дату останнього релізу та активність `eslint-plugin-sqlite`.

## 8. Тестування (vitest)

### Takeaway
Не знайдено первинних джерел; нижче лише висновки.

### Cited Findings
- Прямих джерел про vitest + SQLite у цій сесії не знайдено.

### Inferences
- `:memory:` підтримується обома драйверами (`node:sqlite`: `:memory:` згадано в документації path; location() повертає null для in-memory) — [Node docs](https://nodejs.org/api/sqlite.html). На цій підставі: нова `:memory:` БД на тест, запуск справжніх міграцій у `beforeEach` і без моків драйвера (власна рекомендація).
- better-sqlite3 13.0.1 виправляв прийом plain-об'єктів з інших realm (Jest) — тобто тести в vitest/jest з пулами можуть чутливі до realm; тримати версію >= 13.0.1. — [releases](https://github.com/WiseLibs/better-sqlite3/releases)

### Gaps
- Документація vitest, пул воркерів з нативним модулем, `:memory:` за потоками, не досліджувались.

## 9. Безпека

### Takeaway
SQLite 3.54.0 (2026-10-09) виправив низку CVE (найсерйозніша: CVE-2026-119379, session extension, CVSS 4.0 8.5). better-sqlite3 13.1.1/13.2.0 вже бандлить 3.54.1. `defensive` у `node:sqlite` увімкнено за замовчуванням.

### Cited Findings
- Виправлено у 3.54.0: CVE-2026-119371 (CTE обходить `SQLITE_LIMIT_EXPR_DEPTH`), -119372 (use-after-free FTS3, лише з `SQLITE_ENABLE_FTS3_PARENTHESIS`), -119373 (heap overflow FTS5), -119375 (WAL з малим page size читає неініціалізовану пам'ять, 6.8 Medium), -119376 (COLLATE-ланцюжки), -119377 (authorizer обходиться для USING-стовпця першої таблиці), -119379 (heap overflow у `sqlite3changeset_apply()` при session extension, 8.5 High), -145577 (authorizer обхід у xferOptimization, Low, опубліковано 5 грудня 2026). Виправлено в 3.53.2: CVE-2026-145576 (zipfile over-read; опубліковано 5 грудня 2026). Шість інших CVE sqlite.org позначає "not a bug". — [sqlite.org/cves](https://www.sqlite.org/cves.html); [GHSA-72w2-rjgg-q729](https://github.com/advisories/GHSA-72w2-rjgg-q729); [vuldb 429024](https://vuldb.com/vuln/429024)
- Зв'язок з Node: `applyChangeset` (v22.12.0+) і `setAuthorizer` доступні в `node:sqlite`; чи зібрано Node з session extension і яку версію SQLite бандлить конкретний реліз Node, не підтверджено. Electron 44.9.3 з Node 24.22.0 повідомлено зі SQLite 3.53.4 (до виправлень 3.54.0). — [Node docs](https://nodejs.org/api/sqlite.html); [rome#1633](https://github.com/rome-os/rome/issues/1633)
- Ін'єкції: `node:sqlite` tag store біндить `${}` як параметри; DQS (`enableDoubleQuotedStringLiterals`) за замовчуванням вимкнено. — [Node docs](https://nodejs.org/api/sqlite.html)
- Генеральні детектори ін'єкцій ґрунтуються на конкатенації біля SQL-ключових слів і пропускають динамічні ідентифікатори (самозвіт автора плагіна). — [DEV post](https://dev.to/ofri-peretz/three-sql-injection-patterns-that-still-ship-in-nodejs-and-the-linter-that-catches-them-onb)

### Inferences
- Рекомендація: better-sqlite3 >= 13.1.1 (SQLite 3.54.1); для `node:sqlite` і Electron вимагати свіжий Node/Electron, але версію SQLite всередині конкретного Node треба перевіряти через `SELECT sqlite_version()` (хук/тест).
- Правила: `allowExtension` лишати вимкненим; не відкривати недовірені `.db` без `readOnly` і без обмежень (`limits`, `defensive`); не застосовувати changeset з недовірених джерел до виправленої версії.

### Gaps
- Не знайдено, яку версію SQLite кожен реліз Node (22/24/25/26) бандлить; не знайдено окремих офіційних рекомендацій sqlite.org щодо недовірених файлів БД (сторінка security не відкривалась).

# better-sqlite3: готові рішення та найкращі практики (станом на 2026-12-07)

Метод: npm registry API (`registry.npmjs.org`, `api.npmjs.org/downloads`), GitHub API, сирі файли репозиторіїв (README, docs/*.md, package.json з тарболу 13.2.0), skills.sh (API і сторінки), WebSearch. Усе відкрито 2026-12-07. Те, що вже є в [Node та Електрон.md](../../SQLite%20для%20Python%20і%20Node/Нотатки/Node%20та%20Electron.md) і [Скіли та правила для агентів.md](../../SQLite%20для%20Python%20і%20Node/Нотатки/Скіли%20та%20правила%20для%20агентів.md), тут не повторюється, крім уточнень.

## 1. Пакети для встановлення: better-sqlite3, типи, міграції, хелпери

### Takeaway
`better-sqlite3` 13.2.0 (14 листопада 2026) вимагає Node >= 22, має готові `.node`-бінарники всередині пакета і не має скрипта `install`, тож pnpm не повинен просити схвалення збірки (треба перевірити на реальному проєкті). Власних типів у пакеті немає: потрібен `@types/better-sqlite3` 9.6.0. Готових міграційних бібліотек, що варті впровадження, майже немає: найпопулярніша нішева має ~770 завантажень на тиждень, тож розумніше своя міграція на `PRAGMA user_version` (кілька десятків рядків).

### Cited Findings

**better-sqlite3**
- Остання версія 13.2.0, опублікована 2026-11-14; `engines.node: ">=22"`; ліцензія MIT; єдина залежність `node-addon-api ^8`; 18,58 млн завантажень за тиждень; на GitHub 7 562 зірки, останній push 2026-11-14, 77 відкритих issues, не archived. — [npm registry](https://registry.npmjs.org/better-sqlite3/latest), [npm downloads](https://api.npmjs.org/downloads/point/last-week/better-sqlite3), [GitHub](https://github.com/WiseLibs/better-sqlite3)
- Останні релізи: v13.0.1 (2026-07-21), v13.0.2 (07-29), v13.0.3 (08-05), v13.1.0 і v13.1.1 (11-11), v13.2.0 (11-14). — [GitHub releases API](https://api.github.com/repos/WiseLibs/better-sqlite3/releases)
- Вміст тарболу 13.2.0 (розпакував сам): `binding.gyp`, `deps`, `lib`, `src`, `prebuilds` (27 МБ); `prebuilds/` містить 8 файлів: `darwin-arm64`, `darwin-x64`, `linux-arm64`, `linux-x64`, `linuxmusl-arm64`, `linuxmusl-x64`, `win32-arm64`, `win32-x64` (`.node`). Це N-API-бінарники, тож вони не прив'язані до версії Node. — [npm tarball](https://registry.npmjs.org/better-sqlite3/-/better-sqlite3-13.2.0.tgz)
- `package.json` 13.2.0: `gypfile: false`, `files: [binding.gyp, src, lib, deps, prebuilds]`, скрипти лише `test`, `clean`, `download`, `benchmark`, `build-debug`, `build-release`. Скрипта `install`/`preinstall`/`postinstall` немає. — [npm registry](https://registry.npmjs.org/better-sqlite3/latest)
- README: «Requires a currently supported Node.js version. Prebuilt binaries are available for major platforms/architectures.» — [README](https://github.com/WiseLibs/better-sqlite3/blob/master/README.md)
- Відомі проблеми інсталяції 13.x: на Windows `npm ci` без `node_modules`/lock-файлу все ще викликає `node-gyp rebuild` і падає без Python, попри `gypfile: false` (issue #1516 відкритий, v13.0.3, Node 24.19, npm 11.17); схожий #1503 закрито 2026-08-20; #1523 (Docker alpine) і #1520 (v13 не визначає несумісну систему й не збирає з коду) закрито. — [#1516](https://github.com/WiseLibs/better-sqlite3/issues/1516), [issues search](https://api.github.com/search/issues?q=repo:WiseLibs/better-sqlite3+pnpm)
- Troubleshooting (офіційно): використовувати останню версію і підтримуваний Node; на Windows потрібні "necessary tools"; без пробілів і спецсимволів у шляху проєкту; для Electron згадано `electron-rebuild` і розпакування нативних бібліотек з asar (текст не оновлено під v13, суперечить нотатці про N-API prebuild). — [docs/troubleshooting.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/troubleshooting.md)
- Форк із шифруванням `better-sqlite3-multiple-ciphers` 13.2.0 (2026-11-16), 273 894 завантажень на тиждень, `engines.node >=22`, власні типи (`index.d.ts`). — [npm](https://registry.npmjs.org/better-sqlite3-multiple-ciphers)
- Інший форк: `@rocicorp/zero-sqlite3` 1.2.0 (2026-11-18), «better-sqlite3 on bedrock»; використовується в `@rocicorp/zero`, не досліджував. — [npm search](https://registry.npmjs.org/-/v1/search?text=better-sqlite3%20migrations&size=20)

**Типи**
- `@types/better-sqlite3` latest 9.6.0 (2026-08-01, модифіковано 2026-10-04); залежить від `@types/node: *`; `typeScriptVersion` 5.6; 8,58 млн завантажень на тиждень. Пакет тегується `typesVersions`-подібними dist-tags (ts5.6...ts7.1 -> 9.6.0), попередня лінія була 7.6.13 (2025-04-04). — [npm registry](https://registry.npmjs.org/@types/better-sqlite3)
- Сам `better-sqlite3` 13.2.0 типів не постачає (`types: null`, файлів `.d.ts` у тарболі немає). — [tarball](https://registry.npmjs.org/better-sqlite3/-/better-sqlite3-13.2.0.tgz)
- Нумерація `@types` (9.x) не відповідає версії пакета (13.x); чи покриті в 9.6.0 нові методи 13.0 (`db.explain()`, `preparedStatement.toString()`), не перевіряв (див. Gaps).

**Міграційні та допоміжні пакунки (npm, дані на 2026-12-07)**

| Пакет | Версія / дата | Завантаж./тиждень | Репо | Висновок |
|---|---|---|---|---|
| `@blackglory/better-sqlite3-migrations` | 0.2.3, 2026-10-11 | 769 | 18 зірок, push 2026-10-11 | Робота над `PRAGMA user_version`; peer `better-sqlite3` ^7...^13; `engines.node >=22`; 0.x, один автор. Єдиний живий міграційний пакет саме для better-sqlite3. Не варто брати заради ~30 рядків коду |
| `better-sqlite3-migrations` | не існує на npm (404) | - | - | Гіпотетична назва не підтверджена |
| `better-sqlite3-helper` | 3.1.7, 2023-12-27 | 112 | 53 зірки, push 2024-06-17 | Обгортка з міграціями; peer `@types/better-sqlite3 ^7.6.3`; більше 3 років без релізу. Не брати |
| `better-sqlite3-proxy` | 2.11.6, 2026-10-02 | 136 | 5 зірок | Проксі таблиць як масивів об'єктів; залежить від `quick-erd`; нішеве, не брати |
| `better-sqlite3-schema` | 3.1.11, 2026-10-02 | 2 647 | - | Міграція JSON-даних у/з SQLite; не стосується схеми й типів; не брати |
| `sqlite` (kriasoft/sqlite) | 5.1.1, 2023-11-01 | - | - | Обгортка для `sqlite3`, не для better-sqlite3 |
| `ley` | 0.8.1, 2022-10-10 | - | - | Драйвер-агностичні міграції, не підтримується |

— [npm registry](https://registry.npmjs.org/@blackglory/better-sqlite3-migrations), [helper](https://registry.npmjs.org/better-sqlite3-helper), [proxy](https://registry.npmjs.org/better-sqlite3-proxy), [schema](https://registry.npmjs.org/better-sqlite3-schema), [GitHub BlackGlory](https://github.com/BlackGlory/better-sqlite3-migrations), [GitHub Kauto](https://github.com/Kauto/better-sqlite3-helper)
- Пошук npm за "better-sqlite3 migrations" і "migrate user_version" інших спеціалізованих міграційних пакунків не знайшов (решта результатів: Prisma-адаптер, `typeorm-extension`, `knex-migrator`, `@powersync/node`: це ORM/інші системи, поза обсягом). — [npm search](https://registry.npmjs.org/-/v1/search?text=better-sqlite3%20migrations&size=20)
- Тестових хелперів для better-sqlite3 (на кшталт фікстур) не знайдено; достатньо `new Database(':memory:')`. — [api.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md) (`:memory:` документовано)

### Inferences
- Мінімальний набір для harness: `better-sqlite3` (>=13.2.0 з огляду на SQLite 3.54.1, див. попередні нотатки) + `@types/better-sqlite3`.
- Для pnpm 10/11: оскільки в `package.json` немає install-скрипта і є `gypfile: false`, `ERR_PNPM_IGNORED_BUILDS` для 13.x, найімовірніше, не виникає, а запис `allowBuilds`/`onlyBuiltDependencies` не потрібен. Це висновок із `package.json`, а не перевірка pnpm; єдине підтвердження вимагає `pnpm install` у чистому проєкті. Дві попередні нотатки (Node та Електрон) стверджували, що approval потрібен: це стосувалося, ймовірно, до-13 версій. Безпечне правило harness: якщо `pnpm ignored-builds` перелічує better-sqlite3 - додати дозвіл; інакше не додавати.
- Вимагати `engines.node >= 22` у проєктах з better-sqlite3 13.

### Gaps
- Не запускав `pnpm install better-sqlite3@13.2.0` на pnpm 10 і 11, тож відсутність запиту на схвалення збірки не перевірена експериментально. Для CI-перевірки в harness ця команда і потрібна.
- Не звірив `@types/better-sqlite3` 9.6.0 з новими API 13.x.
- Не перевірив, чи `@rocicorp/zero-sqlite3` дає щось, чого немає в основному пакеті.

## 2. Next.js: serverExternalPackages, standalone, Turbopack

### Takeaway
`better-sqlite3` є у вбудованому списку Next.js `serverExternalPackages` (так само `sqlite3` і `libsql`), тож вручну його додавати не треба для самого пакета. Проблеми виникають із обгортками (адаптерами) та з `output: "standalone"`, коли пакет пов'язаний через несписаний проміжний модуль; надійного первинного опису проблем саме Turbopack + better-sqlite3 я не знайшов.

### Cited Findings
- У `packages/next/src/lib/server-external-packages.jsonc` (гілка canary) є `"better-sqlite3"` (рядок 35), `"@libsql/client"` (11), `"libsql"` (57), `"sqlite3"` (92). — [файл](https://raw.githubusercontent.com/vercel/next.js/canary/packages/next/src/lib/server-external-packages.jsonc)
- Офіційна документація `serverExternalPackages` перелічує `better-sqlite3` і `sqlite3` серед пакетів, що автоматично виключені з бандлінгу; залежності в Server Components і Route Handlers бандляться за замовчуванням. — [docs mdx](https://raw.githubusercontent.com/vercel/next.js/canary/docs/01-app/03-api-reference/05-config/01-next-config-js/serverExternalPackages.mdx)
- Додавання пакета у список було у PR #47327 (закрито 2023-03-20); `libsql` додали PR #55266 (2023). — [PR #47327](https://github.com/vercel/next.js/pull/47327), [#55266](https://github.com/vercel/next.js/issues/55266)
- Реальний випадок «standalone/Docker не завантажує better-sqlite3» після переходу на `next build --webpack`: webpack бандлив адаптер Prisma, пошук `bindings` ішов з неправильного каталогу, а трасування файлів не копіювало `better-sqlite3` у `.next/standalone/node_modules`. Виправлення в тому проєкті: додати `@prisma/adapter-better-sqlite3` і `@prisma/adapter-pg` до `serverExternalPackages`; після цього адаптери, `better-sqlite3` і його `.node` трасуються в standalone. — [jciccio/open-project-manager#174](https://github.com/jciccio/open-project-manager/issues/174) (один проєкт, вторинне; зведення з WebSearch)
- Інша причина в Docker ARM64: встановлення з `--ignore-scripts`, нативний файл не створено; пропонували `npm rebuild better-sqlite3` у Dockerfile. Це стосується старіших/ABI-залежних версій, бо в 13.x `.node` лежить у тарболі. — [OmniRoute#2771](https://github.com/diegosouzapw/OmniRoute/issues/2771) (вторинне)
- Офіційний механізм ручного включення файлів у standalone: `outputFileTracingIncludes` / `outputFileTracingExcludes` (ключі - маршрутні glob-и, значення - glob-и від кореня проєкту); для монорепо потрібен `outputFileTracingRoot`; Turbopack використовує `turbopack.root` як корінь трасування, якщо `outputFileTracingRoot` не задано. — [Next.js output docs](https://nextjs.org/docs/app/api-reference/config/next-config-js/output) (змістовне зведення з WebSearch, не дослівна цитата)
- Окремі Turbopack-проблеми: #59648 (native addon `@napi-rs/image` у route handler) закрито 2026-09-15; #97746 (panic `external modules (request: node:net)`) закрито 2026-08-23; ці issues не про better-sqlite3 прямо. Issue #86379 «Cache Components: Direct DB Access (e.g., SQLite) behaves as Static after Build» закрито 2026-04-24: у Next.js з Cache Components прямий доступ до SQLite у компоненті без динамічного API може бути пререндерений на білді. — [search](https://api.github.com/search/issues?q=repo:vercel/next.js+better-sqlite3&per_page=15&sort=updated), [#86379](https://github.com/vercel/next.js/issues/86379) (заголовок і стан видно; тіло не читав)

### Inferences
- Для harness: у Next.js better-sqlite3 працює «з коробки», якщо імпортується напряму в серверному коді; при імпорті через сторонній пакет-обгортку (адаптер ORM, auth-бібліотеку) цей пакет теж треба додати в `serverExternalPackages`.
- Перевірка «standalone зібрався»: запустити `node .next/standalone/server.js` на тому ж ОС/архітектурі й хоча б один запит до БД; або перевірити наявність `.next/standalone/node_modules/better-sqlite3/prebuilds/<платформа>.node` після `next build`. Це моя пропозиція, не джерело.
- Dockerfile: збирати й запускати на однакових ОС (glibc/musl) і архітектурі: у тарболі є окремі `linux` і `linuxmusl` бінарники.
- Запис SQLite-файлу не підходить для Vercel (з попередніх нотаток); для self-hosted потрібен том.

### Gaps
- Не знайшов жодного первинного опису саме «Turbopack + better-sqlite3 13 + standalone» і не відтворював; `outputFileTracingIncludes` для `.node` не перевірено.
- Не читав тіло issue #86379 і не знаю, як саме проявляється (кешування vs. пререндер).
- Не перевірено, чи трасування standalone копіює `prebuilds/*.node` для всіх платформ (27 МБ пакета) чи лише потрібну.

## 3. Лінтери та статична перевірка

### Takeaway
Єдиний плагін, що перевіряє запити better-sqlite3 проти реальної схеми, - `eslint-plugin-sqlite` (merceyz): 2 зірки, 388 завантажень на тиждень, останній реліз 2026-01-04, peer `better-sqlite3 ^11`, тож із 13.x дасть попередження про peer. Для oxlint (JS-плагіни в alpha) сумісність не підтверджена. Типізована генерація для better-sqlite3 є в `typesql-cli`, `sqlx-ts`, `@sqg/sqg`; `sqlc-gen-typescript` фактично заморожений.

### Cited Findings

**eslint-plugin-sqlite (merceyz)**
- README повністю: «An ESLint plugin that can validate SQLite queries and automatically generate types for query parameters and results when using the `better-sqlite3` library.» — [README](https://raw.githubusercontent.com/merceyz/eslint-plugin-sqlite/main/README.md)
- Налаштування: flat config, `createSqlitePlugin({ getDatabase() {...} })`; `getDatabase` повертає `URL` до файлу `.db` (може залежати від `name` і `filename` лінтованого файлу) або вже відкритий екземпляр `Database` (для додаткового налаштування, наприклад `loadExtension("mod_spatialite")`); у `export default [sqlitePlugin.configs.recommended]`. Для VS Code: `"eslint.runtime": "node"`, якщо мажорна версія Node збігається з проєктною. — там само
- Правила: `valid-query` (запит має підготуватися в SQLite; приклад помилки «in prepare, no such table: user (1)»), `typed-input` (генерує тип вхідних параметрів; іменовані параметри `unknown` потрібно уточнити вручну), `typed-result` (генерує тип рядка результату; невизначені стовпці `unknown`), `parameter-prefix` (єдиний префікс іменованих параметрів: `:` за замовчуванням, `@` або `$`). Конфіг `recommended` вмикає лише `valid-query`, `typed-input`, `typed-result`. — там само
- Тобто так: **перевіряє запити проти схеми**, але схема береться з вже існуючого файлу БД (потрібна міграція перед лінтом). Правила SQL-ін'єкцій у ньому немає. Ліцензія MIT; Rust-крейти, скомпільовані в WebAssembly, вбудовані в пакет. — там само
- npm: 1.6.1 від 2026-01-04, створений 2024-08-31; `engines.node: ^18.18.0 || ^20.9.0 || >=22`; залежності `@types/better-sqlite3`, `@typescript-eslint/utils`, `better-sqlite3`; peer `@types/better-sqlite3 ^7.6.11`, `better-sqlite3 ^11.1.2`, `eslint ^8.57.0 || ^9.0.0`; 388 завантажень на тиждень; GitHub 2 зірки, останній push 2026-01-04, 0 відкритих issues. — [npm](https://registry.npmjs.org/eslint-plugin-sqlite), [GitHub](https://github.com/merceyz/eslint-plugin-sqlite)
- Peer `eslint ^8.57 || ^9`: ESLint 10 не заявлений; `better-sqlite3 ^11.1.2` не покриває 12-13 (peer-попередження; чи працює функціонально з 13, не перевіряв).

**oxlint JS-плагіни**
- «JS plugins are currently in alpha, and remain under active development.» Сумісні з ESLint v9+; реалізовано «almost the entirety of ESLint's plugin API» (обхід AST, виправлення, опції, селектори, SourceCode, scope, code path); **не підтримуються** правила, що залежать від типової інформації TypeScript, і користувацькі формати/парсери (Svelte, Vue, Angular). `parserServices` і `createOnce` на сторінці не згадані. — [oxc.rs: JS plugins](https://oxc.rs/docs/guide/usage/linter/js-plugins.html)
- Версія oxlint 1.97.0 (2026-12-07), 57,95 млн завантажень на тиждень. — [npm](https://registry.npmjs.org/oxlint)

**eslint-plugin-sql (gajus)**
- 3.4.1 від 2026-01-12; 266 283 завантажень на тиждень; 113 зірок; залежності `sql-formatter`, `sql-parse`, `lodash`; peer eslint >=8.1; правила `format`, `no-unsafe-query`, `match-*` (за списком у README); працює з тегованими шаблонами ``sql`...` `` (`sqlTag`, за замовчуванням `sql`) і за налаштуванням `ignoreTagless: true` не чіпає запити без тега. Для better-sqlite3 (`db.prepare("...")`) окремої підтримки немає; `no-unsafe-query` ловить інтерполяції в шаблонних рядках за патерном `[context.matchers]`, потребує налаштування під `.prepare`/`.exec`. — [npm](https://registry.npmjs.org/eslint-plugin-sql), [README](https://raw.githubusercontent.com/gajus/eslint-plugin-sql/main/README.md) (зміст правила `no-unsafe-query` з README перегляд часткований, див. Gaps)

**eslint-plugin-security-node**
- 1.1.4 від 2024-01-03; 69 479 завантажень на тиждень; 106 зірок; останній push 2024-02-21; правила `detect-sql-injection` і `detect-nosql-injection`. Документація правила наводить приклад з `connection.query(... + req.body.username ...)` (mysql); для `db.prepare`/`db.exec` better-sqlite3 покриття не заявлене. Давно не оновлюється. — [npm](https://registry.npmjs.org/eslint-plugin-security-node), [rule doc](https://raw.githubusercontent.com/gkouziik/eslint-plugin-security-node/master/docs/rules/detect-sql-injection.md)
- `eslint-plugin-security` 4.2.1 (2026-10-30), 5,72 млн завантажень на тиждень, SQL-правила не показував. — [npm](https://registry.npmjs.org/eslint-plugin-security)
- `@ts-safeql/eslint-plugin` 5.4.5 (2026-11-23), 86 709 на тиждень: PostgreSQL only (з попередніх нотаток). — [npm](https://registry.npmjs.org/@ts-safeql/eslint-plugin)

**Типізована генерація (поза ORM)**
- `typesql-cli` 0.25.0 (2026-11-06), 1 023 завантажень на тиждень, GitHub `wsporto/typesql` 338 зірок, push 2026-12-01. README: драйвери SQLite - `better-sqlite3` і `bun:sqlite`, також `libsql`, D1. Пише типобезпечні TS-функції з сирих `.sql` файлів. — [npm](https://registry.npmjs.org/typesql-cli), [README](https://raw.githubusercontent.com/wsporto/typesql/main/README.md)
- `@sqg/sqg` 0.28.1 (2026-12-01), 574 на тиждень, `sqg-dev/sqg` 51 зірка; генерує типізований код з SQL; конкретні драйвери не перевіряв. — [npm](https://registry.npmjs.org/@sqg/sqg)
- `sqlx-ts` 0.49.0 (2026-10-11), 1 568 на тиждень, 244 зірки; перевіряє сирий SQL на етапі компіляції для PostgreSQL, MySQL, SQLite; має `postinstall` (завантажує бінарник, `adm-zip`), що в pnpm 10/11 потребує схвалення. Підтримка саме better-sqlite3 у README не названа ("any MySQL, PostgreSQL, or SQLite driver"). — [npm](https://registry.npmjs.org/sqlx-ts), [README](https://raw.githubusercontent.com/JasonShin/sqlx-ts/main/README.md)
- `sqlc-gen-typescript` (sqlc-dev): 522 зірки, останній push 2024-11-26; README: SQLite через better-sqlite3 у "Beta" (`engine: sqlite`, `driver: better-sqlite3`). Заморожений на 2 роки. — [GitHub](https://github.com/sqlc-dev/sqlc-gen-typescript), [README](https://raw.githubusercontent.com/sqlc-dev/sqlc-gen-typescript/main/README.md)
- `typed-sqlite`: не знайдено на npm (404). `better-sqlite3-schema` - це міграція JSON-даних, не типізація. — [npm](https://registry.npmjs.org/typed-sqlite)

### Inferences
- `eslint-plugin-sqlite` - єдина ідея «запит проти реальної схеми» без ORM, але: ESLint-only (у harness ESLint лише для Next.js), потребує готового `.db` у лінті, peer на better-sqlite3 11, 388 завантажень на тиждень, один автор. Радити лише як опційний, у Next.js-проєктах. Чи працює з oxlint, невідомо: `typed-input`/`typed-result` записують типи автофіксом (потрібен `fix`, що oxlint у JS-плагінах підтримує), але `getDatabase` і WASM-модуль потребують перевірки; правила, що використовують типову інформацію, не підтримуються. Не підтверджено.
- Для CI більш практична альтернатива: тест на vitest, що на копії БД після міграцій викликає `db.prepare()` для всіх запитів (SQLite сам повідомить про помилки схеми) - це робить те саме, що `valid-query`, без плагіна. Моя пропозиція.
- Проти SQL-ін'єкцій у oxlint готового правила немає; працює правило в CLAUDE.md і хук-пошук конкатенації в `db.prepare(` / `db.exec(`.

### Gaps
- Не читав повністю `no-unsafe-query` в `eslint-plugin-sql` і не перевіряв, чи він ловить `db.prepare(\`...${x}\`)`.
- Не запускав `eslint-plugin-sqlite` ні з better-sqlite3 13, ні в oxlint.
- Не читав README `@sqg/sqg` докладно; не перевіряв вихід `typesql-cli` у реальному проєкті.

## 4. Runtime і CI-перевірки

### Takeaway
Для better-sqlite3 корисні: `db.pragma('foreign_key_check')`, `integrity_check`, `sqlite_version()` у тесті; усе виконується через звичайні виклики API. Спеціальних готових пакунків для цього немає.

### Cited Findings
- `db.pragma(string, { simple })`: повертає масив рядків; з `simple: true` повертає лише перший стовпець першого рядка, наприклад `db.pragma('cache_size', { simple: true }) // => 32000`. Документація: краще використовувати цей метод замість prepared statements для PRAGMA, бо він «normalizes some odd behavior». — [api.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md)
- `db.explain(sql)` (новий у 13.0.0): повертає байткод EXPLAIN; `db.explain('QUERY PLAN SELECT ...')` дає план запиту; параметри можна не задавати (EXPLAIN не виконує запит). — [api.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md), [releases](https://github.com/WiseLibs/better-sqlite3/releases)
- Приклад очікуваних результатів `PRAGMA foreign_key_check` (порожній масив = ок) і `PRAGMA integrity_check` (один рядок `ok`) - з документації SQLite; тут через better-sqlite3 прямо в сторінках не показано. — [sqlite.org/pragma](https://www.sqlite.org/pragma.html) (відомо з документації SQLite; у цій сесії сторінку не відкривав)
- Версія SQLite, що вбудована, перелічена в `docs/compilation.md`; Next 13.1.1 і 13.2.0 несуть 3.54.1 (з попередніх нотаток). — [compilation.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/compilation.md)

### Inferences
- Тест «smoke»: `new Database(':memory:')`, `db.pragma('foreign_keys', { simple: true }) === 1`, `db.prepare('select sqlite_version()').pluck().get()` >= мінімальна версія з політики безпеки.
- Після міграцій у тесті: `expect(db.pragma('foreign_key_check')).toEqual([])` і `expect(db.pragma('integrity_check', { simple: true })).toBe('ok')`.

### Gaps
- Не перевіряв, що `db.pragma('integrity_check', { simple: true })` повертає саме рядок `'ok'` на 13.2.0 (виглядає закономірно за правилом `simple`).

## 5. Скіли Claude Code про better-sqlite3 (skills.sh і GitHub)

### Takeaway
Скілів із помітною популярністю саме про better-sqlite3 немає. Більшість має 1-38 установок; найбільші - `drizzle-sqlite` (246, Drizzle), `windowsfy` (205, не про SQLite), `better-sqlite3-rebuild` (146), `sqlite-ops` (126). Усі нижче, що я перевірив, мають Pass×3 на skills.sh, крім `sqlite-ops` (Socket Warn). Вміст більшості - загальні поради SQLite з типовим набором PRAGMA, а не тонкощі API better-sqlite3.

### Cited Findings

Пошук `skills.sh/api/search?q=better-sqlite3` (установки на 2026-12-07): `pproenca/dot-skills drizzle-sqlite` 246, `unipds-.../windowsfy` 205, `pproenca/.../drizzle-sqlite-scaffold` 159, `mattpocock/.../better-sqlite3-rebuild` 146, `0xdarkmatter/claude-mods sqlite-ops` 126, `mizchi/skills node-sqlite-vec` 67, `oriolrius/pki-manager-web sqlite` 38, `andrewsrigom/agent-skills drizzle-orm-drivers-and-runtimes` 16, `jasnell/node-skills node-sqlite` 13, `fatih-developer/fth-skills sqlite` 9, `bradtaylorsf/alphaagent-team better-sqlite3-patterns` 5, `smithery.ai better-sqlite3-patterns` 1, `yann-lauwers/skills sqlite-patterns` 3, `aimonk2025/cp-vibecoding vibe-coding-db-bettersqlite` 2, `moodler/liz-tracker node-sqlite-patterns` 2, `nhan03bit/ultrathink sqlite` 1, `gil00pita/lanify sqlite` 1, `alicanerdogan/dotfiles sqlite3-node-integration` 1. — [skills.sh API](https://skills.sh/api/search?q=better-sqlite3&limit=40)

**Повністю прочитані SKILL.md (сирі файли з GitHub), що торкаються better-sqlite3:**

1. `oriolrius/pki-manager-web` → `sqlite` (19,5 КБ; 38 установок; аудити Gen Agent Trust Hub / Socket / Snyk: **Pass / Pass / Pass**). Усе про better-sqlite3 + TypeScript: установка `better-sqlite3` і `@types/better-sqlite3`; `new Database(path)`, `:memory:`, `{ readonly: true }`, `verbose`, `fileMustExist`; рекомендовані PRAGMA `journal_mode=WAL`, `synchronous=NORMAL`, `foreign_keys=ON`, `temp_store=MEMORY`; створення таблиць (`unixepoch()`), підготовлені запити, `db.transaction()`; **помилка**: показує `immediateTransaction.immediate()` як «Optional: make it immediate» над функцією без виклику, тобто неточно (правильно викликати `fn.immediate(args)`); виклик `db.pragma('cache_size', { simple: true })`; `mmap_size = 30000000000` (30 ГБ) і `page_size=4096` як налаштування; best practices: WAL, FK, транзакції для пачок, перевикористання prepared, індекси, `VACUUM`, бекап, «одне з'єднання на процес», обробка constraint-помилок; шаблон «Repository» і «Database Class Wrapper»; ручні міграції. — [SKILL.md](https://github.com/oriolrius/pki-manager-web/blob/HEAD/.claude/skills/sqlite/SKILL.md), [skills.sh](https://skills.sh/oriolrius/pki-manager-web/sqlite)
2. `fatih-developer/fth-skills` → `sqlite` (9 КБ; 9 установок; **Pass×3**). Охоплює Bun, Python, Node, Turso, D1 (дерево рішень із референсами): драйвер для Node - `better-sqlite3`, async - `@libsql/client`; «always-on PRAGMAs» (WAL, `synchronous=NORMAL`, `foreign_keys=ON`, `cache_size=-64000`, `temp_store=MEMORY`, `mmap_size=256MB`); примітка, що WAL зберігається у файлі, а решта PRAGMA - ні (виписано як «set once»); схема: snake_case, `INTEGER PRIMARY KEY AUTOINCREMENT` (суперечить порадам інших скілів); таблиця pitfalls: `SQLITE_BUSY` -> WAL + `BEGIN IMMEDIATE`, масові вставки в транзакції, FK per connection, булеві 0/1, формат часу, не використовувати на NFS/SMB, `wal_checkpoint(TRUNCATE)` при зростанні WAL. — [SKILL.md](https://github.com/fatih-developer/fth-skills/blob/HEAD/skills/sqlite/SKILL.md), [skills.sh](https://skills.sh/fatih-developer/fth-skills/sqlite)
3. `bradtaylorsf/alphaagent-team` → `better-sqlite3-patterns` (8 КБ; 5 установок; **Pass×3** за сторінкою skills.sh). Розділи: установка, з'єднання, початкова конфігурація, prepared statements (створення, прив'язка параметрів, методи), `db.transaction()` і режими `fn.deferred/immediate/exclusive(...)`, вкладені транзакції (savepoints), користувацькі функції (скалярні, агрегати, table-valued), онлайн-бекап `db.backup()`, `serialize/deserialize`, типобезпека TS, патерн Repository, обробка помилок через `Database.SqliteError` з кодами `SQLITE_CONSTRAINT`/`SQLITE_BUSY`/`SQLITE_LOCKED`, `db.open`, `db.inTransaction`. Найточніший щодо API з усіх прочитаних; лежить у плагіні `aai-stack-sqlite` разом зі скілами `sqlite-optimization` і `sqlite-patterns`. — [SKILL.md](https://github.com/bradtaylorsf/alphaagent-team/blob/HEAD/plugins/aai-stack-sqlite/skills/better-sqlite3-patterns/SKILL.md), [skills.sh](https://skills.sh/bradtaylorsf/alphaagent-team/better-sqlite3-patterns)
4. `aimonk2025/cp-vibecoding` → `vibe-coding-db-bettersqlite` (9,7 КБ; 2 установки; аудити не перевіряв). Entry router, чому better-sqlite3 а не sqlite3, налаштування, PRAGMA, міграції, CRUD, транзакції, Drizzle, поради: `db.transaction` для пачок («100x faster»), `.pluck()` для одного стовпця, `.raw()` для масивів; pitfalls: у Electron «Cannot find module 'better-sqlite3'» -> `electron-rebuild` (застаріло для 13.x, див. попередні нотатки); булеві як `INTEGER` 0/1; дати як `INTEGER` (unixepoch) або ISO `TEXT`, не `REAL`; **помилкове твердження**: «WAL mode is per-connection. ... each must set WAL separately» - насправді `journal_mode=WAL` зберігається в самому файлі БД (суперечить fatih-скілу і документації SQLite). Також пише Progress.txt (специфіка автора). — [SKILL.md](https://github.com/aimonk2025/cp-vibecoding/blob/HEAD/skills/vibe-coding-db-bettersqlite/SKILL.md)
5. `alicanerdogan/dotfiles` → `sqlite3-node-integration` (7,5 КБ; 1 установка; аудити не перевіряв). Покроковий рецепт обгортки: залежності (`better-sqlite3`, `ulid`, `@types/better-sqlite3`), клас-обгортка з `init()`, `queryFirst/queryAll/execute`, `migrateUp/migrateDown/generateMigrationFile`, `close()`; формат файлів міграцій; конвенції схеми (PascalCase, snake_case-префікси, ULID `TEXT PRIMARY KEY`, `created_at/updated_at/archived_at`); репозиторії; ініціалізація до старту сервера; graceful shutdown; чекліст. Дуже специфічний під власні конвенції автора - не універсальний. — [SKILL.md](https://github.com/alicanerdogan/dotfiles/blob/HEAD/pi/skills/sqlite3-node-integration/SKILL.md)
6. `nhan03bit/ultrathink` → `sqlite` (15,5 КБ; 1 установка). Шаблон з метаданими `layer/triggers/...`; таблиця «коли SQLite доречний»; PRAGMA; better-sqlite3 (prepared statements «ALWAYS»), libSQL/Turso, Drizzle, FTS5, JSON; best practices: WAL, prepared statements (стверджує «2-5x faster» і «prevents SQL injection»), транзакції для пачок («50 ms проти 5000 ms» для 1000 рядків: без джерела), `busy_timeout`, FK (OFF за замовчуванням), `INTEGER PRIMARY KEY` без `AUTOINCREMENT`, `wal_checkpoint(TRUNCATE)` перед бекапом, `.db/.db-wal/.db-shm` разом; pitfalls: LIKE замість FTS5, NFS, «worker threads для важких запитів», регулярний `VACUUM`/`auto_vacuum`. — [SKILL.md](https://github.com/nhan03bit/ultrathink/blob/HEAD/.claude/skills/sqlite/SKILL.md)
7. `gil00pita/lanify` → `sqlite` (11,9 КБ; 1 установка; **Pass×3**). better-sqlite3 і нативний `node:sqlite` («experimental, Node 22.5+ ... requires --experimental-sqlite» - застаріло); опції `{ readonly, fileMustExist, timeout: 5000, verbose }`; закриття на `exit`/SIGHUP/SIGINT/SIGTERM; CRUD, типізовані prepared, транзакції, агрегати/функції, міграції, бекап; поради: WAL, пачки в транзакції, `EXPLAIN QUERY PLAN`, індекси, `.pluck()`, `.expand()`. — [SKILL.md](https://github.com/gil00pita/lanify/blob/HEAD/.agents/skills/sqlite/SKILL.md), [skills.sh](https://skills.sh/gil00pita/lanify/sqlite)

**Із попередніх нотаток (не перечитував):** `0xdarkmatter/claude-mods sqlite-ops` (126, Socket **Warn**), `jasnell/node-skills node-sqlite` (13, Pass×3, лише `node:sqlite`), `mattpocock/.../better-sqlite3-rebuild` (146; «при `NODE_MODULE_VERSION` mismatch виконай `npm rebuild`»; застаріває з N-API 13.x). Три аудити (Gen Agent Trust Hub / Socket / Snyk) для перелічених у цьому розділі, що я підтвердив сторінкою: `better-sqlite3-patterns` Pass/Pass/Pass; `oriolrius sqlite` Pass/Pass/Pass; `gil00pita sqlite` Pass/Pass/Pass; `fatih sqlite` Pass/Pass/Pass. — [skills.sh](https://skills.sh/)

**Не читав/перевіряв:** `windowsfy` (205; назва не про SQLite, потрапив у пошук випадково), `drizzle-sqlite` і `drizzle-sqlite-scaffold` (ORM, поза обсягом), `yann-lauwers`/`moodler`/`smithery.ai` (1-3 установки; у репозиторіях SKILL.md не знайдено), `mizchi node-sqlite-vec` (розширення векторів), `andrewsrigom`/`dobroslavradosavljevic drizzle-orm-drivers-and-runtimes` (ORM).

**Правила для агентів (CLAUDE.md, AGENTS.md, Cursor, Copilot) про better-sqlite3:** пошук не знайшов жодного файла правил саме для better-sqlite3. Лише загальні SQLite-правила (WAL, FK, параметризовані запити, транзакції для пачок) і PR `agentica-lang/agentica-db#27`, що задає WAL, `foreign_keys=ON`, `busy_timeout=5000` за замовчуванням. — [WebSearch](https://github.com/agentica-lang/agentica-db/pull/27)

### Inferences
- Із прочитаних скілів до harness варто взяти як зразок лише структуру і перелік тем `better-sqlite3-patterns`; більшість скілів повторює PRAGMA-набір і не знає про 13.x (N-API) та про те, що у better-sqlite3 `timeout` за замовчуванням 5000. Є щонайменше два фактичні помилкові місця (WAL «per-connection», `.immediate()` як властивість), тож встановлювати їх як є не варто.
- Корисний чекліст помилок агентів: PRAGMA `foreign_keys` на кожному з'єднанні; `journal_mode=WAL` зберігається у файлі; не `AUTOINCREMENT` без потреби; булеві 0/1; час як `INTEGER`/ISO, не змішувати; `.db-wal`/`.db-shm` не розділяти й додати в `.gitignore`; SQLite не на NFS/SMB.

### Gaps
- Аудити skills.sh для `aimonk`, `alicanerdogan`, `nhan03bit` не відкривав; для `better-sqlite3-rebuild` і `sqlite-ops` - з попередніх нотаток.
- Скіли `sqlite-optimization` і `sqlite-patterns` у плагіні `aai-stack-sqlite` не читав.
- Вміст `windowsfy` не перевіряв; прямого відношення до better-sqlite3 не бачу.

## 6. API better-sqlite3: опції, патерни, підводні камені (з офіційних docs)

### Takeaway
Офіційні docs прямо задають: опції конструктора (`readonly`, `fileMustExist`, `timeout` 5000, `verbose`, `nativeBinding`), `db.pragma()` замість prepared для PRAGMA, `db.transaction()` (з `deferred/immediate/exclusive`, вкладені = savepoints, не для async), WAL для продуктивності з `wal_checkpoint(RESTART)` проти checkpoint starvation, воркери для довгих запитів, `unsafeMode` лише свідомо, режим `defensive` увімкнений за замовчуванням.

### Cited Findings

**Конструктор і опції** — [api.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md)
- `new Database(path, options)`; in-memory БД також створюється з буфера, повернутого `.serialize()`.
- `options.readonly` (за замовч. `false`); `options.fileMustExist` - кидає помилку замість створення файла (ігнорується для in-memory, temporary, readonly, file-descriptor); `options.timeout` - мс очікування при блокованій БД до `SQLITE_BUSY`, за замовч. **5000**; `options.verbose` - функція, яку викликають з кожним SQL-рядком (за замовч. `null`); `options.nativeBinding` - шлях до `better_sqlite3.node` для складних збірок (бандлери, що переміщають файли).

**PRAGMA**
- `db.pragma('cache_size = 32000')`; `db.pragma('cache_size', { simple: true })` повертає перше значення. Використовувати замість prepared statements для PRAGMA. README: «generally important to set the WAL pragma for performance reasons» (`db.pragma('journal_mode = WAL')`). — [api.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md), [README](https://github.com/WiseLibs/better-sqlite3/blob/master/README.md)

**Транзакції**
- `db.transaction(fn)` повертає функцію: виклик = `BEGIN`, повернення = `COMMIT`, виняток = `ROLLBACK` і розповсюдження винятку; є варіанти `.deferred()`, `.immediate()` (`BEGIN IMMEDIATE`), `.exclusive()`; аргументи й повернене значення передаються; доступний той самий `this`.
- Вкладений виклик транзакційної функції стає savepoint; виняток у внутрішній відкочується до savepoint і кидається далі.
- Caveats (дослівно за змістом): не змішувати ручні `BEGIN/COMMIT` із `.transaction()`; сирі `COMMIT`/`ROLLBACK` усередині транзакційної функції не підтримуються; **транзакційні функції не працюють з async** (після першого `await` транзакція вже закомічена), а тримати транзакцію відкритою між тактами event loop - «very bad idea»; SQLite іноді відкочує транзакцію сам (`ON CONFLICT`, `RAISE()`, `SQLITE_FULL`, `SQLITE_BUSY`), тому при перехопленні помилки всередині транзакції перевіряти `db.inTransaction` (`if (!db.inTransaction) throw err;`). — [api.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md)

**exec і prepare**
- `db.prepare(sql)` повертає Statement; `db.exec(sql)` виконує кілька операторів; docs: «performs worse and is less safe than using prepared statements», використовувати лише для SQL із зовнішнього джерела (зазвичай файл міграції). — [api.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md)

**Statement: `.iterate()`, `.pluck()`, `.expand()`, `.raw()`**
- Посилання на ці методи є в `api.md`, зокрема `Statement#iterate()`, `pluck(toggle)`, `expand(toggle)`, `raw(toggle)`; докладні описи в цій сесії не відкривав (обсяг файла обрізав). Те, що `iterate` не допускає зміни БД під час ітерації (це «unsafe» за `docs/unsafe.md`), підтверджено: «Mutating the database while iterating through a query's result set» блокується, поки не ввімкнено `unsafeMode`. — [api.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md), [unsafe.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/unsafe.md)

**BigInt (`safeIntegers`)**
- `db.defaultSafeIntegers(bool)` (усі нові statements) і `stmt.safeIntegers(bool)`; з увімкненим режимом INTEGER повертаються як `bigint` без втрати точності (приклад `1152735103331642317n`); 64-бітні значення можна біндити (`2n ** 63n - 1n`); для користувацьких функцій є опція `safeIntegers`. — [docs/integer.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/integer.md)

**Бекап, serialize, закриття, розширення**
- `db.backup(destination, [options])` -> Promise; БД можна використовувати під час бекапу; зміни, зроблені тим самим з'єднанням, потрапляють у бекап; зміни **іншим** з'єднанням можуть змусити перезапустити бекап (текст обрізано в моєму зчитуванні); за замовчуванням 100 сторінок за такт event loop; опція `progress` (об'єкт із `totalPages` і `remainingPages`; повернене число змінює швидкість, `0` призупиняє; виняток у колбеку скасовує бекап); опція `attached` для приєднаної БД. — [api.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/api.md)
- `db.serialize([options])` -> Buffer (опція `attached`); приклад `const buffer = db.serialize(); db.close();`. — там само
- `db.close()`: після закриття statements створювати й виконувати не можна; приклад у docs - `process.on('exit', () => db.close())` + обробка SIGHUP/SIGINT/SIGTERM через `process.exit(128 + n)`. Властивості: `.open`, `.inTransaction`, `.readonly`, `.memory`, `.name` (перші три підтверджено). — там само
- `db.loadExtension(path, [entryPoint])`: відповідальність за сумісність скомпільованого розширення з бандлованою версією SQLite лежить на користувачеві; нові версії better-sqlite3 періодично оновлюють SQLite (див. `docs/compilation.md`). — там само

**Defensive / unsafe**
- «By default, better-sqlite3 prevents you from doing things that might corrupt your database or cause undefined behavior.» До цього належать усе, що блокує `SQLITE_DBCONFIG_DEFENSIVE`, і зміна БД під час ітерації; `db.unsafeMode()` / `unsafeMode(true|false)` вимикає захист «at your own risk». Із 13.2.0 `unsafeMode()` кидає помилку на закритій БД. — [docs/unsafe.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/unsafe.md), [releases](https://github.com/WiseLibs/better-sqlite3/releases)
- Компіляційні опції: серед них `SQLITE_THREADSAFE=2`, `SQLITE_USE_URI=0`, `SQLITE_OMIT_SHARED_CACHE`, `SQLITE_OMIT_DEPRECATED`, `SQLITE_SOUNDEX`, `SQLITE_ENABLE_DESERIALIZE`. — [docs/compilation.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/compilation.md)

**WAL та checkpoint starvation (docs/performance.md, дослівно за змістом)**
- «Concurrently reading and writing from an SQLite database can be very slow in some cases... it's recommended to turn on WAL mode.»
- Недоліки WAL: транзакції з ATTACH атомарні для кожної БД окремо, але не для набору; рідкісна «checkpoint starvation»; апаратні/системні обмеження (посилання на sqlite.org/wal).
- Checkpoint starvation: SQLite не може переробити WAL через безперервні паралельні читання, WAL росте без меж. «If you don't access the database from multiple processes or threads simultaneously, you'll never encounter this issue.» Рецепт: за потреби `db.pragma('wal_checkpoint(RESTART)')`, наприклад перевіркою розміру `foobar.db-wal` через `fs.stat` у `setInterval(...).unref()` кожні 5 секунд.
- Довговічність: дистрибутив SQLite зібрано з `SQLITE_DEFAULT_WAL_SYNCHRONOUS=1`, тож у WAL режимі `synchronous` за замовчуванням `NORMAL` (невелика втрата durability); змінити: `db.pragma('synchronous = FULL')`. — [performance.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/performance.md)

**Потоки (docs/threads.md)**
- Для більшості програм better-sqlite3 досить швидкий у головному потоці; для дуже повільних запитів - worker threads. Приклад: пул воркерів (кількість - `os.availableParallelism()`), кожен воркер відкриває власне з'єднання `require('better-sqlite3')('foobar.db')`, отримує `{ sql, parameters }`, виконує `db.prepare(sql).all(...parameters)` і шле результат назад; головний потік ставить завдання в чергу, перезапускає воркерів, що впали; об'єкт `db` між потоками не передається. — [threads.md](https://github.com/WiseLibs/better-sqlite3/blob/master/docs/threads.md)
- Відомі релізи про воркери: 13.0.1 (plain-об'єкти з інших realm, напр. Jest) і 13.0.2 (аборти процесу від зупинених воркерів) - з попередніх нотаток.

### Inferences
- Рекомендований каркас відкриття (всі пункти - з docs, збірка моя): `new Database(path, { fileMustExist: true })` для існуючих БД; одразу `db.pragma('journal_mode = WAL')`, `db.pragma('foreign_keys = ON')`; `timeout` лишити 5000 (або явно); `synchronous` вирішити явно (WAL-за-замовчуванням NORMAL).
- Записи через `db.transaction(...).immediate(...)`, бо `BEGIN DEFERRED` при апгрейді read -> write може дати `SQLITE_BUSY` (це відомий механізм SQLite, не процитований із better-sqlite3 docs; джерела skills.sh повторюють пораду `BEGIN IMMEDIATE`).
- Заборона `async`-функцій у `db.transaction()` - обов'язкове правило для linter/агента (документовано).
- `.iterate()` економить пам'ять на великих вибірках, але не можна змінювати БД під час ітерації (поки `unsafeMode` вимкнено) - це підтверджено; різницю в швидкості з `.all()` ґрунтуючись на docs не стверджую.
- Закривати БД: `db.close()` при завершенні (SIGINT/SIGTERM) - так показано в docs.

### Gaps
- Не прочитав докладно підрозділи `Statement#iterate/pluck/expand/raw` і розділ `.run()/.get()/.all()` у `api.md`; про `expand` (дублікати імен стовпців через префікс таблиці) і `raw` відомо лише з назв і сторонніх скілів.
- Не підтверджено з docs, що `safeIntegers` не діє за замовчуванням (виглядає так: за замовчуванням числа; прямо цитати не зберіг).
- Не перевірив `docs/benchmark.md` і `docs/tips.md` (файли `tips.md` у master не знайдено у вибірці).
- Docs `db.backup()` перечитано частково (обрізання на рядках).

# Безпека Electron-застосунків (electron-vite + electron-builder): прогалини харнесу, інструменти, вердикти

Стан на грудень 2026. Усе нижче перевірено на першоджерелах, окрім місць, позначених "вторинне джерело" або в "Gaps".

## 1. Офіційний чекліст безпеки Electron проти поточного правила харнесу

### Takeaway
Правило `electron.md` покриває приблизно 14 із 20 пунктів чекліста (прямо або через дефолти). Не покриті або покриті лише побічно: пункт 1 (HTTPS), 11-12 (webview), 16 (актуальна версія, лише "Dependabot бампить"), 19 (fuses частково), 20 (що саме віддає preload). Жодного з покритих пунктів харнес не перевіряє механічно: це лише текст правила, окрім заборони імпортів Node/Electron у renderer (oxlint).

### Cited Findings
- Чекліст містить 20 пунктів: 1 HTTPS, 2 без Node у remote-контенті, 3 contextIsolation, 4 sandbox, 5 permission handler, 6 webSecurity, 7 CSP, 8 allowRunningInsecureContent, 9 experimental features, 10 enableBlinkFeatures, 11 allowpopups у webview, 12 перевірка webview options, 13 обмеження навігації (парсити URL, а не порівнювати рядки), 14 обмеження нових вікон, 15 shell.openExternal з недовіреним вводом, 16 актуальна версія Electron, 17 валідація IPC-відправника, 18 уникати file://, 19 перевірити fuses, 20 не віддавати Electron API недовіреному контенту (не прокидати сирий ipcRenderer/event через preload) — [Electron: Security](https://www.electronjs.org/docs/latest/tutorial/security)
- Правило харнесу (прочитано локально, `modules/electron/electron-app/electron/.claude/rules/harness/electron.md`) явно містить: contextIsolation/sandbox/nodeIntegration за замовчуванням; заборона webSecurity:false, allowRunningInsecureContent, experimentalFeatures, enableBlinkFeatures; will-navigate cancel; setWindowOpenHandler deny; openExternal з allow-list схем; setPermissionRequestHandler deny за замовчуванням; CSP із `script-src 'self'`; IPC: фіксований список каналів, перевірка `event.senderFrame`, валідація payload; custom protocol замість file:// з realpath; Dependabot бампить electron.
- Конфіг `electron-builder.yml` у харнесі вже має блок `electronFuses`: runAsNode false, enableNodeOptionsEnvironmentVariable false, enableNodeCliInspectArguments false, onlyLoadAppFromAsar true, enableEmbeddedAsarIntegrityValidation true (локальний файл `modules/electron/electron-app/electron/desktop/electron-builder.yml`).
- `.oxlintrc.json` модуля `electron-oxlint` забороняє в `src/renderer/**` імпорти `electron`, `fs`, `path`, `child_process`, `os`, `node:*`, `**/main/**`, `**/preload/**`. Правил на webPreferences, IPC, openExternal немає (локальний файл).
- Побічні нотатки з документації: дефолти змінювалися у версіях 5, 12 і 20; сторінка не згадує Electronegativity (вона прибрана з документації, PR electron/electron#48878 за вторинним джерелом) — [Doyensec: ElectroNG is now open source](https://blog.doyensec.com/2026/10/27/electrong-oss.html)

### Таблиця покриття (пункт чекліста: стан)
- 1 HTTPS для віддаленого контенту: не покрито явно (правило каже "вікно вантажить лише власний UI", тому ризик малий, але рядка про заборону `http:`/віддаленого `loadURL` немає).
- 2, 3, 4: покрито (дефолти). Не перевіряється кодом.
- 5: покрито текстом.
- 6, 8, 9, 10: покрито текстом.
- 7: покрито текстом ("`script-src 'self'`"); немає перевірки, що CSP справді є в зібраному `index.html`, і що немає `unsafe-inline`/`unsafe-eval`/`*`.
- 11, 12 (webview): не покрито. Дефолт: `webviewTag` вимкнений, тож досить заборонити `webviewTag: true`.
- 13, 14: покрито текстом; чекліст вимагає парсити URL (`new URL`) і порівнювати origin, у правилі цього уточнення немає.
- 15: покрито (allow-list схем).
- 16: частково (є лише "Dependabot або автор бампить"); немає перевірки, що версія в межах вікна підтримки (див. питання 5).
- 17: покрито текстом (`senderFrame`), без перевірки. Фактично `event.senderFrame` — підхід із чекліста.
- 18: покрито текстом, але `grantFileProtocolExtraPrivileges` fuse не вимкнено (див. питання 2).
- 19: частково (5 fuses з 9).
- 20: не покрито: правило не каже "не віддавай `ipcRenderer`/`ipcRenderer.on` повністю, не віддавай event-об'єкт, одна функція на канал".

### Inferences
- Найбільша прогалина — не відсутність правил, а відсутність механічної перевірки: все, окрім заборони імпортів, тримається на тому, що Claude прочитає rule. Для харнесу (де "що перевіряє check, те й працює") це головний висновок.
- Три пункти, яких немає в правилі, дешеві для додавання одним рядком: HTTPS/`webviewTag`, "не віддавай ipcRenderer", "парсити URL у will-navigate".

### Gaps
- Не перевірялося, чи UI у зібраному вигляді вантажиться через `loadFile` (file://) чи через custom protocol: у правилі написано "built files otherwise", що двозначно.

## 2. Fuses (`@electron/fuses`) і ASAR integrity

### Takeaway
Харнес уже вмикає 5 найважливіших fuses. Не вимкнено: `grantFileProtocolExtraPrivileges` (за замовчуванням ввімкнений) і не ввімкнено `enableCookieEncryption`. electron-builder 26 підтримує все через `electronFuses` і перевертає fuses до підпису. ASAR integrity на macOS має дві відомі обхідні категорії, тож це страховка від локального тампера, а не повний захист.

### Cited Findings
- Список fuses і дефолти: runAsNode (за замовч. ввімкнено; вимкнути, якщо не треба), cookieEncryption (вимкнено; більшості можна вмикати, одностороннє: вимкнення потім псує сховище; на macOS потрібен підпис), nodeOptions (ввімкнено; більшості можна вимикати), nodeCliInspect (ввімкнено; більшості вимикати), embeddedAsarIntegrityValidation (вимкнено; більшості вмикати), onlyLoadAppFromAsar (вимкнено; разом з integrity не дає завантажити неперевірений код), loadBrowserProcessSpecificV8Snapshot (вимкнено; без рекомендації, може підвищити безпеку ціною старту main), grantFileProtocolExtraPrivileges (ввімкнено; вимкнути, якщо не вантажиш з file://; краще custom protocols), wasmTrapHandlers (ввімкнено; без рекомендації) — [Electron: Fuses](https://www.electronjs.org/docs/latest/tutorial/fuses)
- Перевірка: `npx @electron/fuses read --app /Applications/Foo.app` — [Electron: Fuses](https://www.electronjs.org/docs/latest/tutorial/fuses)
- electron-builder: ключ `electronFuses` (з'явився в 26.0.0-alpha.2, використовує `@electron/fuses`); fuses перевертаються після пакування і до підпису, тож підпис покриває змінений бінарник; на Apple Silicon ad-hoc підпис накладається автоматично; усі властивості необов'язкові; через `afterPack` можна викликати `context.packager.addElectronFuses(context, fuses)` із `strictlyRequireAllFuses: true`, щоб помічати нові fuses — [electron-builder: Adding Electron Fuses](https://www.electron.build/docs/tutorials/adding-electron-fuses/); ключ з 26.0.0-alpha.2 — вторинне джерело (пошукова видача).
- ASAR integrity: macOS з Electron 16, Windows з Electron 30; Linux не підтримується (вторинне джерело). Без `onlyLoadAppFromAsar` перевірку можна обійти через шлях пошуку коду. Хеш заголовка вставляє electron-builder у `Info.plist` (`ElectronAsarIntegrity`) та ресурс Windows. Працює лише якщо `asar.disableIntegrity` не true — [Electron: ASAR Integrity](https://www.electronjs.org/docs/latest/tutorial/asar-integrity), [electron-builder fuses](https://www.electron.build/docs/tutorials/adding-electron-fuses/)
- На macOS з Electron 41+ electron-builder вбудовує в Electron Framework дайджест Info.plist-хешів (`mac.asarIntegrityDigest`, увімкнено за замовчуванням), щоб неможливо було підмінити хеші в plist — [electron-builder fuses](https://www.electron.build/docs/tutorials/adding-electron-fuses/)
- CVE-2025-55305 (GHSA-vmqv-hx8q-j7mg, CVSS 6.1, 2025-09-03): V8 heap snapshots (`v8_context_snapshot.bin`) не входили в перевірку integrity, локальний тампер давав виконання коду попри fuses і підпис. Торкалося лише застосунків із двома integrity fuses. Виправлено в 35.7.5, 36.8.1, 37.3.1, 38.0.0-beta.6 — [Trail of Bits](https://blog.trailofbits.com/2025/09/03/subverting-code-integrity-checks-to-locally-backdoor-signal-1password-slack-and-more/) (опис версій і CVSS — через [CVE-2025-55305 на CIRCL](https://cvepremium.circl.lu/vuln/CVE-2025-55305), вторинне)
- Попередні обходи: CVE-2023-44402 (підміна каталогом `app.asar`, виправлено в 22.3.24/23.3.14/24.8.3/25.8.1/26.2.1/27.0.0-alpha.7), CVE-2024-46992 (лише Windows) — [GHSA-7m48-wc93-9g85](https://github.com/advisories/GHSA-7m48-wc93-9g85), вторинна видача.
- Опублікована 2026-11-30 advisory GHSA-296p-m29w-w257 "ASAR integrity validation can be bypassed on macOS" (Moderate) — лише заголовок зі сторінки списку advisories [electron/electron advisories](https://github.com/electron/electron/security/advisories); текст не вдалося відкрити (404).
- Модель загрози integrity: потрібен запис у файли застосунку; Trail of Bits наголошує, що застосунки у user-writable каталогах уразливіші; fuses без інших заходів не зупиняють усе — [Trail of Bits](https://blog.trailofbits.com/2025/09/03/subverting-code-integrity-checks-to-locally-backdoor-signal-1password-slack-and-more/)
- Нативні модулі в `app.asar.unpacked` лежать поза integrity-хешем (вторинне джерело, пошукова видача про electron-builder).

### Inferences
- Рекомендація для харнесу: додати `enableCookieEncryption: true` (одностороннє, тому спершу вирішити свідомо; у харнесі підпис ad-hoc, а на macOS fuse вимагає підпису, ad-hoc може вистачати, але це треба перевірити) і `grantFileProtocolExtraPrivileges: false` (якщо UI вантажиться через custom protocol; якщо через `loadFile`, вимкнення може зламати fetch/модулі з file:// — потрібен тест на збірці).
- `loadBrowserProcessSpecificV8Snapshot: true` варто розглянути як дешеве додаткове зміцнення з огляду на CVE-2025-55305, але ціна — час старту main; без рекомендації з документації.
- Додати `strictlyRequireAllFuses` через `afterPack`: тоді нова fuse у новому Electron зламає збірку, і її доведеться вирішити свідомо. Це легка "автоматична" перевірка актуальності.
- Перевірка "fuses на зібраному бінарнику" (`npx @electron/fuses read --app desktop/dist/mac*/X.app`) реалізується скриптом у `dist`-кроці або тесті; Stop-хук непридатний (збірка повільна), краще pre-push/CI.

### Gaps
- Дефолти fuses у самому electron-builder (що береться, якщо поле не вказане) у документації не знайдено.
- Текст GHSA-296p-m29w-w257 і прямий список змін у новому Electron для нього не вдалося отримати.

## 3. Статичний аналіз: Electronegativity, ElectroNG, eslint/oxlint, Semgrep, CodeQL

### Takeaway
Electronegativity заархівовано (24.10.2026), наступник — ElectroNG (Doyensec), з 27.10.2026 відкритий під Apache-2.0, але це десктопний застосунок із оновленнями останніх років 2024 р.; придатність як CI-крок сумнівна. Реальних "один інструмент, що все закриває" немає: найпрактичніше свій невеликий тест/скрипт + за бажанням Semgrep/electron-audit.

### Cited Findings
- Репозиторій doyensec/electronegativity заархівовано власником 24.10.2026, README радить ElectroNG — [GitHub](https://github.com/doyensec/electronegativity)
- ElectroNG: Doyensec відкрив застосунок і ядро ElectroNG-core під Apache-2.0 (допис 27.10.2026); раніше платний ($688/рік, з 2022); близько 60 перевірок, понад 650 відомих вразливостей Electron; "останні великі оновлення 2024"; результати на сучасних застосунках можуть бути неповні; Doyensec просить допомоги спільноти — [Doyensec blog](https://blog.doyensec.com/2026/10/27/electrong-oss.html), [GitHub ElectroNG](https://github.com/doyensec/ElectroNG) (деталі про вигляд CLI/CI не знайдено; get-electrong.com дає лише слоган)
- electron-audit (gyugyu86): MIT, v0.1.11, 2 зірки, 22 правила (webPreferences ×7, CSP ×4, виконання команд ×3, IPC ×1, openExternal/window-open/remote loadURL ×3, remote data ×1, гігієна ×3 включно з відсутнім signing config і застарілою версією Electron), `npx electron-audit <path>`, виходи json/markdown/SARIF, dataflow в межах однієї функції, жорстко зашита базова версія Electron; EA051 (перевірка підпису electron-updater) відкладено; сам автор каже, що це не заміна Electronegativity — [GitHub](https://github.com/gyugyu86/electron-audit)
- `@noctcore/eslint-plugin-electron` 0.1.0: правила `webpreferences-locked` (recommended), `ipc-handler-validates-sender` (opt-in), `no-shell-outside-allowlist` (opt-in) — [реліз](https://github.com/noctcore/eslint-plugins/releases/tag/%40noctcore/eslint-plugin-electron%400.1.0)
- `eslint-plugin-secure-coding` (ofri-peretz) має правило `no-electron-security-issues` і заявляє підтримку ESLint 8.40/9/10 + Oxlint — [GitHub](https://github.com/ofri-peretz/eslint/tree/main/packages/eslint-plugin-secure-coding) (за пошуковою видачею; не перевірено, чи справді працює в oxlint як JS-плагін)
- `@microsoft/eslint-plugin-sdl` (правило `no-electron-node-integration`) заархівовано 13.08.2026 — за пошуковою видачею, першоджерело не відкривалося.
- Semgrep: у Boost Security документації перелічено правила для Electron (allow-http, disable-websecurity, experimental-features, blink-integration, context-isolation, nodejs-integration) — [Boost Security](https://docs.boostsecurity.io/rules/semgrep_javascript.html). Безкоштовний taint у Semgrep OSS обмежений однією функцією (вторинне: [DEV](https://dev.to/gyugyu86/electrons-docs-quietly-dropped-their-recommended-security-tool-what-now), який написав автор electron-audit — тобто зацікавлене джерело).
- CodeQL: за тим самим вторинним джерелом, є кілька Electron-специфічних запитів; власні докази не знайдено.

### Inferences
- Вердикти (грудень 2026):
  - Electronegativity: не брати (архів).
  - ElectroNG: не брати в харнес зараз (UI-застосунок, оновлення 2024, дуже свіжий OSS); відстежувати як джерело переліку перевірок і vulnerability-бази.
  - electron-audit: можна як необов'язковий pre-push/CI-крок із `--strict` вимкненим і зафіксованою версією, але pre-1.0, одна людина, 2 зірки: ризик залежності. Радше не додавати в обов'язкову частину.
  - `@noctcore/eslint-plugin-electron`: ідея правильна (саме ті правила, яких бракує), але 0.1.0, ESLint-плагін; harness використовує oxlint, тож потрібен JS-plugin режим oxlint (не перевірено) або окремий ESLint-запуск. Не брати.
  - Semgrep: безкоштовні правила на webPreferences/CSP добре лягають на CI; у харнесі нового інструмента ще не буде, тому ціна підключення вища за вигоду від 5-6 правил, які можна перевірити простим тестом.
  - CodeQL: корисний на CI GitHub загалом, але Electron-покриття мале; це окреме питання "SAST у харнесі", не Electron-специфічне.
- Найкращий співвідношення вартість/користь: власний vitest-тест, що парсить main-процес (через TypeScript AST або навіть regex) і перевіряє `webPreferences`, відсутність `webviewTag`, `shell.openExternal`, наявність `setWindowOpenHandler`/`will-navigate`/permission handler.

### Gaps
- Не знайдено документації CLI/CI-використання ElectroNG-core; не перевірено, чи вміє oxlint запускати ESLint-плагіни (JS plugins) стабільно в грудні 2026.
- Maintainer/активність Semgrep-правил для Electron не перевіряли.

## 4. Чи може харнес перевіряти конфіг автоматично

### Takeaway
Так, і це найцінніший додаток: три прості перевірки (вихідний код, зібраний `index.html`, зібраний бінарник) закривають більшість пунктів без нових залежностей. Місце: тест у `electron-vitest` (Stop/pre-push), перевірка fuses на артефакті — у `dist`-кроці або CI.

### Cited Findings
- `npx @electron/fuses read --app <шлях>` читає стан fuses зібраного застосунку — [Electron: Fuses](https://www.electronjs.org/docs/latest/tutorial/fuses)
- electron-builder (злито 25.10.2026, у наступному мажорі v27, ще без номера релізу) додає `electron-builder verify [dir]`: перевіряє підписи `.app`, stapled-квитки нотаризації, Authenticode, підписані update-маніфести; з `forceCodeSigning` будь-який пропущений підпис/нотаризація стає помилкою — [PR #10440](https://github.com/electron-userland/electron-builder/pull/10440)
- electron-audit має в наборі перевірку "відсутній CSP" (читає `<meta>` у HTML), але лише для вихідних файлів — [GitHub](https://github.com/gyugyu86/electron-audit)

### Inferences
- Пропонований набір (усе дешеве, без мережі):
  1. Тест вихідного коду: у `src/main/**` кожне `new BrowserWindow` не містить `nodeIntegration: true`, `contextIsolation: false`, `sandbox: false`, `webSecurity: false`, `allowRunningInsecureContent`, `webviewTag: true`; є виклики `setWindowOpenHandler`, `will-navigate`, `setPermissionRequestHandler`; `shell.openExternal` лише поруч із allow-list; у preload немає `exposeInMainWorld` із сирим `ipcRenderer`. Це "per-edit" ідея: oxlint `no-restricted-syntax`/`no-restricted-properties` для простих заборон (наприклад, `webviewTag`, `sandbox: false`) — дешевше за тест, спрацьовує на кожну правку.
  2. Тест `index.html`: є `<meta http-equiv="Content-Security-Policy">`, `script-src 'self'`, немає `unsafe-eval`; у dev Vite потребує послаблення, тому перевіряти зібраний `out/renderer/index.html`.
  3. Скрипт fuses: після `dist` запускати `@electron/fuses read` і порівнювати з очікуваним списком з `electron-builder.yml`.
  4. Перевірка версії Electron проти вікна підтримки (розділ 5), не частіше раз на день (мережа).
- Хуки: простий oxlint-правила — per-edit; тест вихідного коду — Stop (швидкий, без збірки); fuses на артефакті й `electron-builder verify` — pre-push/CI (потребує збірки).

### Gaps
- Не перевірялося, чи `@electron/fuses read` працює на Linux/CI без запуску бінарника (за описом читає байти) і чи вміє читати `.app` усередині `dmg` (треба змонтувати або читати з `dist/mac*/`).

## 5. Автооновлення, підпис/нотаризація, підтримувані версії

### Takeaway
Для ad-hoc підпису автооновлення не буде безпечним: на macOS Squirrel.Mac вимагає підпис того самого Team ID, на Windows `electron-updater` звіряє `publisherName`. Для дистрибуції потрібні Developer ID + notarize, на Windows — Azure Artifact Signing (колишній Trusted Signing) або сертифікат. Підтримувані зараз Electron: 43, 44, 45.

### Cited Findings
- Політика: підтримуються три останні стабільні мажори, лише останній мінор кожного — [Electron timelines](https://www.electronjs.org/docs/latest/tutorial/electron-timelines)
- Розклад (грудень 2026): 45.0.0 (стабільний 20.10.2026, Chromium 156, EOL 27.04.2027 ориентовно), 44.0.0 (24.08.2026, Chromium 152, EOL 02.03.2027), 43.0.0 (29.06.2026, Chromium 150, EOL 05.01.2027), 42 (EOL 20.10.2026), 41 і старші — EOL; 46.0.0 стабільний 05.01.2027 (орієнтовно) — [releases.electronjs.org/schedule](https://releases.electronjs.org/schedule). Дати з позначкою "†" на сторінці орієнтовні.
- Практична перевірка: Electron підтримує мінорне виправлення в межах мажора, тож порівнювати треба версію Electron, а не рядок Chromium: Electron 44.11.1 мав виправлення, але звітував Chromium 152.0.7977.169 (вторинне джерело про CVE-2026-125350) — [nexuain.com](https://nexuain.com/blog/chromium-xml-uaf-electron-runtime-check)
- macOS: потрібен підпис для автооновлення; електрон-апдейтер віддає zip Squirrel.Mac, що звіряє підпис з запущеним застосунком; на Windows `publisherName` пишеться в `app-update.yml` і звіряється з Authenticode підписом NSIS-інсталятора — [electron-builder: Auto Update](https://www.electron.build/docs/features/auto-update/) (деталі через пошукову видачу)
- 2020: Doyensec знайшли обхід перевірки підпису в electron-updater (порівняння рядків CN) — [Doyensec](https://blog.doyensec.com/2020/02/24/electron-updater-update-signature-bypass.html), старе, виправлено.
- Doyensec 02.2026: електрон-апдейтер не закриває чотири загрози: даунґрейд, цілісність, TOCTOU, версія не для прод; рекомендація: Ed25519-підписи над SHA-256 + версія, мінімальна версія, окремі ключі/канали, TLS — [Doyensec: Building a Secure Electron Auto-Updater](https://blog.doyensec.com/2026/02/16/electron-safe-updater.html)
- electron-builder v27 (за документацією v27, ще не реліз у цих даних): підписаний Ed25519 `latest*.yml`, публічний ключ у `app-update.yml`, перевірка перед завантаженням — [electron-builder: Auto Update (v27 docs)](https://www.electron.build/docs/features/auto-update/), [Key Rotation](https://www.electron.build/docs/features/key-rotation/) (вторинна видача; точний стан релізу не підтверджено)
- Нотаризація в electron-builder 26: `mac.notarize: true` + `hardenedRuntime: true`, entitlements (`com.apple.security.cs.allow-jit` потрібен Electron), stapling автоматично; пропускається, якщо немає Apple-змінних; потрібні `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`, `CSC_LINK`, `CSC_KEY_PASSWORD` — [electron-builder: Notarization v26](https://www.electron.build/v26/docs/notarization/)
- Windows: `win.azureSignOptions` (`publisherName`, `endpoint`, `certificateProfileName`, `codeSigningAccountName`), змінні `AZURE_TENANT_ID/CLIENT_ID/CLIENT_SECRET`, роль "Trusted Signing Certificate Profile Signer"; взаємовиключно з `signtoolOptions`; відома гонка при паралельному підписі (issue #9076); сервіс перейменовано в Azure Artifact Signing — [electron-builder: Windows code signing](https://www.electron.build/code-signing-win) (вторинна видача)
- Поточний харнес: `identity: "-"` і правило "для дистрибуції замінити на Developer ID і додати нотаризацію".

### Inferences
- Для харнесу корисна перевірка перед релізом: "якщо в проєкті є `electron-updater` у залежностях, то `identity` не `-`/null, `notarize` увімкнено (mac), `azureSignOptions`/`signtoolOptions` (win) задані". Тобто перевірка "autoUpdater без підпису" — прямий кандидат на правило + перевірку.
- Для підтримки версії: скрипт читає `electron` з `package.json` (точна версія з lockfile), порівнює з `releases.electronjs.org` (або з вбудованою таблицею, що зістарюється) і попереджає, коли мажор поза трьома останніми. Dependabot уже в харнесі, але сам не гарантує, що мажор оновлюється (мажори Electron — частина груп).

### Gaps
- Не відкрито першоджерело електрон-білдера для автооновлення (лише пошукові підсумки); не підтверджено, чи v27 вийшов.
- Дати EOL з "†" — орієнтовні.

## 6. Свіжі CVE Electron і що з них випливає (2025-2026)

### Takeaway
Рівень ризику для типового локального застосунку, що не вантажить віддалений контент: поточні advisories переважно торкаються permission-handler, custom protocol, sandbox-успадкування й ASAR integrity; половина захищається тим, що харнес уже вимагає (deny за замовчуванням, `setWindowOpenHandler`, мінімум фіч). Решта лікується лише оновленням Electron.

### Cited Findings
- CVE-2025-55305 / GHSA-vmqv-hx8q-j7mg (09.2025): ASAR integrity через V8 snapshot (див. розділ 2).
- CVE-2026-34767 (04.2026, moderate): HTTP response header injection у custom protocol handlers (`protocol.handle`, `registerSchemesAsPrivileged`) і `webRequest.onHeadersReceived`; виправлено в 38.8.6, 39.8.3, 40.8.3, 41.0.3 — [GHSA-4p4r-m79c-wq3v](https://github.com/advisories/GHSA-4p4r-m79c-wq3v)
- 29.09.2026: CVE-2026-102677 (high, 7.8) — кеш sandboxed preload можна отруїти скомпрометованим renderer, виправлено в 42.10.0, 43.5.0, 44.0.0-beta.6; CVE-2026-102674 (8.2) — вікна, відкриті з sandboxed документа, не успадковують sandbox, не торкається, якщо `setWindowOpenHandler` забороняє вікна; CVE-2026-102675 (7.4) — крос-origin читання відповідей custom protocol — вторинна видача з [GitHub Advisory DB](https://github.com/advisories/GHSA-qmv3-fv6v-rmhq) та [GitLab Advisory DB](https://advisories.gitlab.com/npm/electron/CVE-2026-102674/)
- 10.2026 (список за [electron/electron advisories](https://github.com/electron/electron/security/advisories)): permission-перевірки HID/USB і pointer lock та `openExternal` атрибутовані не тому origin/кадру (moderate), GPU-frame geometry довіряється (low), compromised eMudhra intermediate certificates (high, 22.10.2026)
- 30.11.2026: `protocol.registerSource` дозволяє cross-origin читання без `corsEnabled` (high), `setCertificateVerifyProc` не викликається для деяких паралельних з'єднань (moderate), вікна з посилань не успадковують сесію/webPreferences opener (moderate), ASAR integrity bypass macOS (moderate) — [electron/electron advisories](https://github.com/electron/electron/security/advisories)
- Chromium zero-days 2026: восьмий експлуатований у Chrome — CVE-2026-125350 (XML use-after-free, патч 09.11.2026, CISA KEV 10.11.2026); також CVE-2026-11645 (V8, червень, Chrome/Edge/Brave/Electron), CVE-2026-85046 (V8, 3 вер), CVE-2026-87491 (V8, 8 вер). Публічних звітів про експлуатацію саме Electron-застосунків не знайдено — [nexuain.com](https://nexuain.com/blog/chromium-xml-uaf-electron-runtime-check), [byteiota](https://byteiota.com/cve-2026-85046-chrome-v8-zero-day-patch-electron/); усе це вторинні агрегатори, номери CVE у видачі мають нетипову довжину, тому перед використанням у звіті звірити з NVD/GHSA.
- Electron описує Chromium-виправлення у release notes як "Backported fixes" без CVE (за вторинним джерелом [safeguard.sh](https://safeguard.sh/resources/blog/electron-september-2026-advisories-chromium-backports)).

### Inferences
- Висновок 1: "Тримати Electron на актуальному мінорі підтримуваного мажора" — це реальний захист, і одного Dependabot мало. Правило має казати "оновлювати мінор негайно, мажор у вікні підтримки", а не "бампить Dependabot".
- Висновок 2: ідеї правила про permission handler (deny за замовчуванням), `setWindowOpenHandler` (deny) і "без `webviewTag`" вже зменшують дію чималої частини advisories. Варто додати "не вмикати HID/USB/pointer lock дозволи".
- Висновок 3: custom protocol (як у правилі) сам був ціллю двох advisories (header injection, cross-origin read): значить custom protocol треба тримати мінімальним, без `corsEnabled`/`bypassCSP`, а `protocol.registerSource` не використовувати.
- Висновок 4: integrity fuses — не повний захист (3 обходи за 2 роки); цінність у зменшенні поверхні, а не у гарантії.

### Gaps
- Не отримано повні тексти advisories 2026 року (багато URL повертали 404 або недоступні); CVE-номери і CVSS для 2026 взято з вторинних підсумків пошуку і мають перевірятися.
- Не знайдено окремих Electron-advisories за 2025 рік, окрім CVE-2025-55305; сторінку advisories переглянуто лише по першій сторінці (з 8).

## Запропонований пріоритет змін для харнесу (для автора звіту)
1. Правило: додати 3-4 рядки (HTTPS/`webviewTag`, "не віддавай ipcRenderer", `new URL` у навігації, "мінор Electron оновлювати негайно, мажор тримати в вікні підтримки", "custom protocol без `bypassCSP`/`corsEnabled`").
2. Fuses: додати `enableCookieEncryption` (після рішення), `grantFileProtocolExtraPrivileges: false` (після перевірки способу завантаження UI), розглянути `loadBrowserProcessSpecificV8Snapshot`; `strictlyRequireAllFuses` через `afterPack`.
3. Перевірки без нових залежностей: oxlint `no-restricted-syntax` для простих заборон (per-edit), vitest-тест на main/preload/index.html (Stop), `@electron/fuses read` на артефакті (pre-push/CI).
4. Підпис: перевірка "є `electron-updater` → не ad-hoc, notarize, Windows-підпис" перед релізом; `electron-builder verify` і `forceCodeSigning`, коли v27 вийде.
5. Інструменти: Electronegativity — ні; ElectroNG — спостерігати; electron-audit і `@noctcore/eslint-plugin-electron` — pre-1.0, не обов'язкові.

# Безпека JavaScript та TypeScript проєктів (React Vite, Next.js App Router, Node Express і Fastify), стан на грудень 2026

Примітка щодо методу: швидкість інструментів не вимірювалась локально (npx не запускався), усі цифри швидкості взято з джерел. Багато порівнянь (Semgrep проти CodeQL, eslint-plugin-security) походять від агрегаторів або від автора конкурентного набору плагінів, це позначено. Рекомендації «куди підключити» у розділах «Висновки» є моїми, а не з джерел.

## 1. Статичний лінт безпеки (eslint-plugin-security, no-unsanitized, sdl, правила React, oxlint, Semgrep, CodeQL)

### Takeaway
Для oxlint немає нативного порту eslint-plugin-security, але нативно є кілька важливих правил (react/no-danger, jsx-no-script-url, jsx-no-target-blank, no-eval, no-new-func, no-implied-eval, iframe-missing-sandbox). `@microsoft/eslint-plugin-sdl` архівовано у серпні 2026, тож його не брати. eslint-plugin-security шумний (особливо detect-object-injection). Semgrep CE швидкий, але шумніший за CodeQL; CodeQL повільніший, точніший, годиться для CI, не для Stop.

### Cited Findings
- Oxlint: `react/jsx-no-script-url` (категорія suspicious, з v0.13.2), `react/no-danger` (restriction, з v0.0.14), `no-script-url` (style, з v0.2.15) є нативно — [Oxc: no-script-url](https://oxc.rs/docs/guide/usage/linter/rules/eslint/no-script-url), [PR у chatbot-template](https://github.com/IndrajeetPatil/chatbot-template/pull/217)
- Один проєкт перевірив конфіг oxlint і побачив, що спрацьовують react/no-danger, jsx-no-script-url, jsx-no-target-blank, iframe-missing-sandbox, no-eval, no-new-func, no-implied-eval; `innerHTML`/`outerHTML` покривались через `no-restricted-properties`, `dangerouslySetInnerHTML` через `id-denylist` — [PR #217](https://github.com/IndrajeetPatil/chatbot-template/pull/217)
- Нативного порту eslint-plugin-security в oxlint немає, але його можна завантажити через експериментальні JS-плагіни oxlint; один проєкт вмикає лише detect-unsafe-regex, detect-non-literal-regexp, detect-eval-with-expression, detect-bidi-characters і вимикає шумні detect-object-injection та detect-non-literal-fs-filename — [PR rawmind/titl](https://github.com/rawmind/titl/pull/16)
- Бенчмарк автора конкурентних плагінів (Interlace, не нейтральний): вбудовані правила oxlint зловили лише no-eval з 12 класів вразливостей; eslint-plugin-security покриває 5 з 12 — [Ofri Peretz](https://ofriperetz.dev/articles/your-eslint-security-plugin-is-missing-80-of-vulnerabilities-i-have-proof)
- Сторонній `oxlint-plugin-secure-coding` існує (Interlace), нейтральних даних про якість немає — [реліз](https://github.com/ofri-peretz/eslint/releases/tag/oxlint-plugin-secure-coding%406.4.13)
- eslint-plugin-security: v4.2.1, 4,3 млн завантажень на тиждень за npm (Snyk 3,5 млн, Socket 2,5 млн), 4.0.0 вийшов у лютому 2026 з detect-bidi-characters, перейшов в eslint-community у 2023; старі статті про «не підтримується» застаріли — [npm](https://www.npmjs.com/package/eslint-plugin-security), [Socket](https://socket.dev/npm/package/eslint-plugin-security)
- README eslint-plugin-security сам попереджає про багато хибних спрацювань; у бенчмарку автора конкурента detect-object-injection дає 8 з 11 хибних спрацювань (точність 20% для цього правила), спрацьовує навіть після `VALID_KEYS.includes(key)` — [DEV: false-positive tax](https://dev.to/ofri-peretz/the-false-positive-tax-a-11-tpfp-analysis-of-eslint-plugin-security-1kkg)
- `@microsoft/eslint-plugin-sdl`: репозиторій архівовано 13 серпня 2026, README каже, що більше не підтримується, остання версія 1.1.0 (лютий 2025); пакет збирає правила інших плагінів, зокрема typescript-eslint та eslint-plugin-security — [npmtrends / GitHub](https://github.com/microsoft/eslint-plugin-sdl/releases), [npm](https://www.npmjs.com/package/@microsoft/eslint-plugin-sdl)
- `eslint-plugin-no-unsanitized` (Mozilla): v4.1.5, підтримує ESLint 10, ~1,1 млн завантажень на тиждень; покриває лише DOM XSS sinks (innerHTML, insertAdjacentHTML тощо), у бенчмарку не розпізнає DOMPurify (хибне спрацювання) — [релізи](https://github.com/mozilla/eslint-plugin-no-unsanitized/releases), [npmtrends](https://npmtrends.com/@microsoft/eslint-plugin-sdl-vs-eslint-plugin-no-unsanitized-vs-eslint-plugin-security-vs-eslint-plugin-sonarjs-vs-eslint-plugin-xss)
- Semgrep: медіанний час CI-скану 10 секунд за одним джерелом; 10-30 с проти 10-60+ хв CodeQL за іншим; на моно-репо Semgrep 2-5 хв, CodeQL 25-60 хв — [appsecsanta](https://appsecsanta.com/sast-tools/semgrep-vs-codeql), [konvu](https://konvu.com/compare/semgrep-vs-codeql)
- Хибні спрацювання: за одним бенчмарком CodeQL 5% проти Semgrep 12%; за іншим на 12 кодових базах community-набір Semgrep дав ~3x більше знахідок, FP 28% проти 11% у CodeQL; обережніший огляд каже, що обидва мають високий FP (68% і 75% на невразливих випадках); цифри з агрегаторів неузгоджені — [DEV: Semgrep vs CodeQL](https://dev.to/rahulxsingh/semgrep-vs-codeql-lightweight-patterns-vs-semantic-analysis-for-sast-2026-412k), [appsecsanta](https://appsecsanta.com/sast-tools/semgrep-vs-codeql)
- Semgrep CE робить лише taint в межах однієї функції (на 50-71% менше true positive, ніж Pro, за дослідженням Doyensec); Opengrep (форк CE, LGPL 2.1) має міжфункційний і міжфайловий taint у відкритому рушії — [appsecsanta](https://appsecsanta.com/sast-tools/semgrep-vs-codeql), [Semgrep: Opengrep](https://semgrep.dev/docs/faq/comparisons/opengrep)
- Ліцензія правил Semgrep (з грудня 2024) — Semgrep Rules License v1.0, не відкрита; для внутрішнього використання на приватному коді дозволено; рушій LGPL 2.1; CE безкоштовний, 2800+ правил, без логіну — [Semgrep: ліцензія/FAQ](https://semgrep.dev/docs/faq/overview), [огляд](https://appsecsanta.com/semgrep)
- Прямих тестів наборів p/nextjs і p/expressjs у знайдених джерелах немає — [пошук](https://appsecsanta.com/sast-tools/semgrep-vs-codeql)

### Inferences
- Для Stop-хука (секунди) годяться лише швидкі лінт-правила, які вже є в oxlint/ESLint; Semgrep з кількома rulesets і CodeQL краще на pre-push або CI.
- Для oxlint-проєктів достатньо увімкнути вже наявні нативні правила (react/no-danger, jsx-no-script-url, jsx-no-target-blank, no-eval, no-new-func, no-implied-eval, iframe-missing-sandbox) без додаткових залежностей. eslint-plugin-security через JS-плагін oxlint доцільний лише для 3-4 правил з низьким шумом.
- Для ESLint-проєктів (Next.js): eslint-plugin-security без detect-object-injection і detect-non-literal-fs-filename, плюс no-unsanitized; sdl не брати.
- CodeQL для публічних репозиторіїв безкоштовний у GitHub Actions, для приватних потрібен GitHub Advanced Security (у джерелах цього не підтверджено, тому лише припущення).

### Gaps
- Не виміряно швидкість на реальному проєкті. Реальних даних про p/nextjs, p/expressjs, p/react не знайдено.
- Список саме тих правил typescript-eslint, що стосуються безпеки (no-floating-promises, no-unsafe-*, no-misused-promises) не знайдено у джерелах; відомо лише, що sdl їх реекспортував.
- Умови безкоштовного CodeQL для приватних репозиторіїв у 2026 не перевірено.

## 2. Аудит залежностей (npm audit, pnpm audit, osv-scanner, audit-ci, Socket, Snyk)

### Takeaway
Старі кінцеві точки аудиту npm повернули 410 з 15 квітня 2026 (повне відключення після 15 липня 2026). npm CLI вже на новій точці (`/advisories/bulk`), а pnpm 10 і старіші зламані, фікс лише в pnpm 11. Без акаунтів підходять `npm audit` (або pnpm 11) і osv-scanner.

### Cited Findings
- Реєстр npm вимкнув `/-/npm/v1/security/audits` і `/audits/quick`: з 15 квітня 2026 відповідь 410 («use the bulk advisory endpoint»), повне вимкнення після 15 липня 2026; заміна: `/-/npm/v1/security/advisories/bulk` — [pnpm issue #11265](https://github.com/pnpm/pnpm/issues/11265), [JFrog](https://jfrog.com/help/r/artifactory-npm-legacy-audit-api-endpoints-retired)
- `pnpm audit` зламався на v10.33.0 і всіх раніших 10.x; pnpm 11 викликає лише bulk-точку; bulk не повертає CVE, тому `auditConfig.ignoreCves` замінено на `auditConfig.ignoreGhsas`, старий ключ не розпізнається — [pnpm issue #11265](https://github.com/pnpm/pnpm/issues/11265), [PR #11268](https://github.com/pnpm/pnpm/pull/11268), [pnpm 11.0](https://pnpm.io/blog/releases/11.0)
- npm CLI з npm 7 питає bulk-точку першою, у npm 11 fallback на quick-audit видалено — [pnpm issue #11265](https://github.com/pnpm/pnpm/issues/11265)
- Користувач повідомив 4 вересня 2026 про таймаути bulk-точки у pnpm 11.1.3 на GitHub Actions після вбудованих повторів — [pnpm issue #13033](https://github.com/pnpm/pnpm/issues/13033)
- osv-scanner (Google): V2.0.0 17 березня 2025, останній знайдений v2.7.0 (12 жовтня 2026), у 2026 вийшли v2.4-v2.7; v2.5.0 (серпень) перейшов на OSV-SCALIBR; v2.6.0 додала pkg:git purl для git-залежностей у JS lockfile, щоб прибрати FP — [CHANGELOG](https://raw.githubusercontent.com/google/osv-scanner/main/CHANGELOG.md), [appsecsanta](https://appsecsanta.com/osv-scanner)
- Guided remediation в osv-scanner (npm package.json, package-lock.json) досі позначено експериментальним; може запускати скрипти пакетного менеджера, результати треба перевіряти людиною — [Guided Remediation](https://google.github.io/osv-scanner/experimental/guided-remediation/)
- Socket Firewall Free (`sfw`): без ключа API, префікс `sfw npm install`, блокує підтверджено шкідливі пакети, лише публічні реєстри; нема інтеграції з оболонкою, тож без префікса захисту нема — [sfw-free](https://github.com/SocketDev/sfw-free), [Zenn](https://zenn.dev/hayashim/articles/try-safe-chain-and-socket-firewall-free?locale=en)
- Aikido Safe Chain: обгортка npm/npx/yarn/pnpm, `safe-chain setup` додає aliases, версія 1.5.30, ліцензія AGPL-3.0-or-later, містить cooldown для нових версій — [npm](https://www.npmjs.com/package/@aikidosec/safe-chain)
- `npm audit signatures` перевіряє підписи реєстру та атестації provenance для встановлених пакетів — [Socket / InfoQ огляд npm 12](https://www.infoq.com/news/2026/08/npm-12-released/)
- Нейтральних даних про audit-ci, better-npm-audit, Snyk CLI free tier знайдено не було (див. прогалини).

### Inferences
- Для pre-push/CI без акаунтів: `npm audit --audit-level=high` (npm CLI підходить і для pnpm-проєктів за словами джерела) або `pnpm audit` лише на pnpm 11+; osv-scanner як резервний/другий варіант (інша база, окремий бінарник, потрібне встановлення).
- Через нестабільність bulk-точки у CI варто мати повтор і не робити audit жорстким блоком на мережеву помилку (відрізняти 'знайдено вразливість' від 'сервіс недоступний').
- Dependabot security updates вже частково покриває цю тему на стороні GitHub; harness додає лише гейт.

### Gaps
- audit-ci, better-npm-audit, Snyk CLI free tier (ліміти тестів на місяць, потреба в акаунті): не досліджено через ліміт запитів.
- Час роботи osv-scanner і npm audit на типовому проєкті не виміряно.
- Реальний рівень FP `npm audit` (транзитивні dev-залежності) у джерелах не кількісний.

## 3. Захист ланцюга постачання (після Shai-Hulud, chalk/debug)

### Takeaway
Нативно є все потрібне. pnpm 10 не запускає скрипти залежностей за замовчуванням, pnpm 11 додає `minimumReleaseAge` 1 день, `strictDepBuilds`, `blockExoticSubdeps` за замовчуванням. npm має `min-release-age` (з 11.10.0, вимкнено за замовчуванням, у днях), а npm 12 (8 липня 2026) вимикає скрипти встановлення і git/URL-залежності за замовчуванням.

### Cited Findings
- pnpm: `minimumReleaseAge` додано у 10.16.0, `minimumReleaseAgeExclude` з патернами з 10.17.0; одиниця хвилини; перевірка лише при резолві (frozen-lockfile не зачіпає); у pnpm 11 за замовчуванням 1440 (1 день) — [pnpm supply-chain-security](https://pnpm.io/supply-chain-security), [pnpm 11.0](https://pnpm.io/blog/releases/11.0)
- pnpm 10 перестав запускати lifecycle-скрипти залежностей за замовчуванням, дозвіл через `onlyBuiltDependencies`; `allowBuilds` з 10.26; у pnpm 11 старі `onlyBuiltDependencies`, `neverBuiltDependencies`, `ignoredBuiltDependencies`, `ignoreDepScripts` видалено, лишився `allowBuilds` (мапа ім'я до boolean) — [pnpm 11.0](https://pnpm.io/blog/releases/11.0)
- pnpm: `strictDepBuilds` увімкнено за замовчуванням (install падає, якщо у залежності є заборонений build-скрипт), `blockExoticSubdeps` за замовчуванням, `trustPolicy: no-downgrade` блокує пакет, чий рівень довіри впав, `dangerouslyAllowAllBuilds` не радять — [pnpm supply-chain-security](https://pnpm.io/supply-chain-security)
- npm 11.10.0 (лютий 2026) додав `min-release-age` (дні, вимкнено за замовчуванням); старіші npm мовчки ігнорують; несумісний із `--before`; виключень поки немає (issue #8994) — [Brandon Pugh](https://www.brandonpugh.com/til/node/package-version-cooldown/), [Craig Ory](https://craigory.dev/blog/2026-05-29/package-manager-release-cooldown/)
- npm 12 (8 липня 2026): `allowScripts` за замовчуванням вимкнено (скрипти залежностей, включно з неявним node-gyp rebuild, не запускаються), `--allow-git` і `--allow-remote` за замовчуванням none, `strict-allow-scripts` перетворює пропуск на помилку для CI, `npm approve-scripts`; наявний `ignore-scripts=true` має пріоритет і мовчки ламає allowlist; ці зміни доступні з попередженнями з npm 11.16.0 — [InfoQ](https://www.infoq.com/news/2026/08/npm-12-released/), [Socket: npm 12](https://socket.dev/blog/npm-12), [GitHub community #198547](https://github.com/orgs/community/discussions/198547)
- Shai-Hulud 2.0: 21-23 листопада 2025, preinstall-скрипт збирав секрети через TruffleHog, реєстрував self-hosted runner, торкнувся ~700-1000 пакетів і 20-28 тис. репозиторіїв (оцінки вендорів) — [Lumifi](https://www.lumificyber.com/threat-library/shai-hulud-2-0-npm-worm-second-wave-supply-chain-compromise-of-github-ci-cd/), [Brandefense](https://brandefense.io/knowledge-hub/incidents/shai-hulud-npm-2025/)
- Реакція GitHub: план від 22 вересня 2025, 9 грудня 2025 відкликано всі класичні токени, TOTP 2FA замінено на WebAuthn, trusted publishing GA з 31 липня 2025 — [GitHub Blog](https://blog.github.com/security/supply-chain-security/our-plan-for-a-more-secure-npm-supply-chain/), [Safeguard](https://safeguard.sh/resources/blog/npm-publishing-changes-after-shai-hulud-maintainer-checklist)
- Trusted publishing не повний захист: одне джерело (вторинне) повідомляє, що у травні 2026 варіант Shai-Hulud опублікував пакети TanStack із легітимним provenance через OIDC-токен у runner проєкту — [DEV](https://dev.to/marco_odev/npm-supply-chain-the-worm-that-walked-in-through-trusted-publishing-4pm8)
- Cooldown і `npm ci`/lockfile рекомендують разом зі скриптами вимкненими — [okulbida](https://okulbida.com/posts/axios-npm-supply-chain-min-release-age/)
- Мінус cooldown: затримує і виправлення безпеки на той самий строк — [gajus](https://gajus.com/blog/3-pnpm-settings-to-protect-yourself-from-supply-chain-attacks)

### Inferences
- Харнес може сам не ставити сторонній інструмент: достатньо перевірити й за потреби прописати нативні налаштування (`pnpm-workspace.yaml`: `minimumReleaseAge`, `allowBuilds`; `.npmrc`: `min-release-age`, `strict-allow-scripts`) і правило для Claude «не додавати пакет до allowBuilds без запиту».
- Якщо у проєкті npm < 11.10, `min-release-age` мовчки не діє, тож перевірку версії npm варто додати до setup.
- Dependabot cooldown (`cooldown` у dependabot.yml) логічно узгоджує оновлення з min-release-age; у знайдених джерелах це не підтверджено.

### Gaps
- lockfile-lint (maintainer, актуальність, потреба у 2026, коли pnpm 11 має `blockExoticSubdeps` і npm 12 `--allow-git`): не досліджено.
- Деталі chalk/debug (вересень 2025) не перевірено первинним джерелом.
- Чи набрав npm аналог `trustPolicy`: у джерелах не знайдено.

## 4. Next.js (App Router)

### Takeaway
Офіційна позиція: Data Access Layer (`server-only`, авторизація всередині, DTO), кожна Server Action сама перевіряє автентифікацію і авторизацію, валідує вхід, повертає мінімум. Критично підтримувати `next` актуальним: у 2026 було 51 advisory (14 у 2025), безпекові релізи щомісяця, з 16.4 `next dev`/`next build` попереджають про вразливу версію.

### Cited Findings
- Офіційний гайд (оновлено 2026-11-11): три підходи (HTTP API, Data Access Layer для нових проєктів, component-level для прототипів), радять один підхід; DAL має працювати лише на сервері, перевіряти права, повертати мінімальні DTO; `process.env` читає лише DAL — [Next.js: Data Security](https://nextjs.org/docs/app/guides/data-security)
- Server Action досяжна прямим POST; page-level перевірка не поширюється на action; треба auth і authorization (IDOR) усередині кожної; валідувати вхід (formData, params, headers, searchParams); повертати лише потрібне; rate limiting для дорогих операцій — [Next.js: Data Security](https://nextjs.org/docs/app/guides/data-security)
- Taint API: `experimental_taintObjectReference`, `experimental_taintUniqueValue`, вмикається `experimental.taint: true`; це додатковий шар, фільтрувати в DAL усе одно треба — [Next.js: Data Security](https://nextjs.org/docs/app/guides/data-security)
- `import 'server-only'` дає помилку збірки при імпорті у клієнтський код; змінні `NEXT_PUBLIC_` потрапляють у клієнт, решта лише на сервері — [Next.js: Data Security](https://nextjs.org/docs/app/guides/data-security)
- Закриття (closures) Server Action шифруються ключем на збірку; для кількох інстансів задають `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`; CSRF: лише POST + порівняння Origin/Host, додаткові хости через `experimental.serverActions.allowedOrigins` — [Next.js: Data Security](https://nextjs.org/docs/app/guides/data-security)
- Список перевірки аудиту від Next.js: DAL, `"use client"` пропси, `"use server"` файли (валідація, повторна авторизація, власність ресурсу, повернення), папки `[param]`, а `proxy.ts` і `route.ts` перевіряти як традиційні точки входу — [Next.js: Data Security](https://nextjs.org/docs/app/guides/data-security)
- CSP (гайд оновлено 2026-11-16): nonce через `proxy.ts` (раніше middleware), потребує динамічного рендерингу, вимикає статичну оптимізацію/ISR, PPR несумісний; без nonce CSP у `next.config.js` `headers()`; експериментальний SRI (`experimental.sri`) дає хеш-CSP зі статикою; у dev потрібен `'unsafe-eval'` — [Next.js: CSP](https://nextjs.org/docs/app/guides/content-security-policy)
- CVE-2025-29927 (21 березня 2025, CVSS 9.1): заголовок `x-middleware-subrequest` дозволяв пропустити middleware; зачеплено 11.1.4-15.2.2; фікси 15.2.3, 14.2.25, 13.5.9, 12.3.5; урок: middleware не єдиний шар авторизації, перевіряти біля даних, внутрішні заголовки вважати недовіреними — [ProjectDiscovery](https://projectdiscovery.io/blog/nextjs-middleware-authorization-bypass), [Datadog](https://securitylabs.datadoghq.com/articles/nextjs-middleware-auth-bypass/)
- React2Shell CVE-2025-55182 (CVSS 10.0, RCE без автентифікації у React Server Components, розкрито 3 грудня 2025); Next.js ID CVE-2025-66478 злито як дубль; виправлені Next.js: 16.0.7, 15.5.7, 15.4.8, 15.3.6, 15.2.6, 15.1.9, 15.0.5; React: 19.0.1, 19.1.2, 19.2.1, далі 19.0.3, 19.1.4, 19.2.3 (через CVE-2025-55183/55184); обхідного шляху немає; оновлення лише react недостатньо, треба `next`; `npx fix-react2shell-next`; Pages Router, Edge Runtime і Next 13/14 stable не зачеплено — [Zscaler](https://www.zscaler.com/blogs/security-research/react2shell-remote-code-execution-vulnerability-cve-2025-55182), [Microsoft](https://www.microsoft.com/en-us/security/blog/2025/12/15/defending-against-the-cve-2025-55182-react2shell-vulnerability-in-react-server-components/)
- 2026: Vercel (17 листопада 2026) — 51 advisory за рік, проти 14 у 2025 і 6 у 2024, перехід на щомісячні анонсовані релізи; травень 2026: 13 advisory (middleware/proxy bypass, DoS, SSRF, cache poisoning, XSS; фікси 15.5.18 і 16.2.6); критичні RCE: ImageResponse (CVSS 9.5, фікс 16.3.6) і Image Optimization API з SVG (CVE-2026-96889, 15.5.28 і 16.4.1); листопад: 16.4.5 і 15.5.29; Next.js 14 і старіші виправлень не отримують; станом на 27 листопада 2026 жодна з 2026 не в CISA KEV — [vinish.dev](https://vinish.dev/nextjs-security-releases-vulnerability-warnings), [turbostarter](https://www.turbostarter.dev/blog/nextjs-security-update-october-2026), [GitHub advisories](https://github.com/vercel/next.js/security/advisories) (агрегатори, звіряти з офіційним списком)
- З Next.js 16.4 `next dev` і `next build` повідомляють, що поточна версія має відому вразливість; DevTools показує панель Vulnerability Insight; `npx next@canary upgrade --agent` — [vinish.dev](https://vinish.dev/nextjs-security-releases-vulnerability-warnings) (первинне джерело: [Next.js blog](https://nextjs.org/blog/how-were-using-ai-to-make-nextjs-more-secure), не відкрито)

### Inferences
- Найкращий детермінований детектор вразливих версій для харнесу: `npm audit`/osv-scanner на pre-push/CI (бази GHSA містять ці advisories), плюс правило «тримати next на останньому патчі своєї мажорної лінії». Для Next ≤14 вразливості лишаються без фіксу, тож це окремий сигнал «оновити мажорну».
- Перевіряти статично можна: наявність `'use server'` файлів без виклику `auth()`/DAL (Semgrep-правило або кастомний ESLint), відсутність `import 'server-only'` у DAL-файлах, `NEXT_PUBLIC_` у назвах секретів, відсутність security headers у `next.config`. Готових плагінів для цього у знайдених джерелах немає (гейп).
- Правило для Claude: DAL + auth у кожній action + Zod-валідація, не покладатись на `proxy.ts` як єдину перевірку.

### Gaps
- Не відкрито первинний допис Vercel про щомісячні релізи; дані 2026 року з агрегаторів.
- Не знайдено готового ESLint/Semgrep-правила «Server Action без auth». Невідомо, чи є таке в p/nextjs.
- Список рекомендованих security headers для `next.config` (HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy) із офіційних джерел не зібрано.

## 5. React (Vite)

### Takeaway
Головні ризики: XSS через `dangerouslySetInnerHTML` і `javascript:` URL (ловиться нативними правилами oxlint), секрети у `VITE_`-змінних (потрапляють у клієнтський бандл) і CVE dev-сервера (`server.fs.deny`), особливо при `--host`.

### Cited Findings
- Vite 4.5.6, 5.4.12, 6.0.9 (20 січня 2025, GHSA-vg6x-rcgg-rjx6) додали перевірку Host (`server.allowedHosts`, за замовчуванням `[]`; localhost, `*.localhost` та IP працюють), `server.cors` вимкнено; `allowedHosts: true` відкриває DNS rebinding і виток вихідного коду; перевірка пропускається на HTTPS — [коміт bd896fb](https://github.com/vitejs/vite/commit/bd896fb5f312fc0ff1730166d1d142fc0d34ba6d), [safeguard.sh](https://safeguard.sh/resources/blog/vite-dev-server-host-and-allowedhosts-is-it-safe-to-expose)
- Серія обходів `server.fs.deny`: CVE-2025-31486 (квітень 2025, лише при `--host`/`server.host`), CVE-2025-62522 (20 жовтня 2025, backslash на Windows; фікси 7.1.11, 7.0.8, 6.4.1, 5.4.21), CVE-2026-39364 (квітень 2026, 7.5 high, фікс 7.3.2 і 8.0.5), CVE-2026-53571 (15 червня 2026, Windows alternate paths; 6.4.3, 7.3.5, 8.0.16), GHSA-8g5g-mxqh-grgj (21 жовтня 2026, v6.4.4 неповно перенесла фікс, виправлено у 6.4.5) — [Hacktron changelog](https://www.hacktron.ai/security-changelog/vite), [GHSA-93m4-6634-74q7](https://github.com/advisories/GHSA-93m4-6634-74q7), [GHSA-8g5g-mxqh-grgj](https://github.com/advisories/GHSA-8g5g-mxqh-grgj)
- Нативні правила oxlint для React: `react/no-danger`, `react/jsx-no-script-url`, `react/jsx-no-target-blank`, `iframe-missing-sandbox` — [PR #217](https://github.com/IndrajeetPatil/chatbot-template/pull/217)
- DOMPurify: не знайдено первинного джерела у цьому дослідженні; єдине відоме: eslint-plugin-no-unsanitized не розпізнає DOMPurify — [DEV](https://dev.to/ofri-peretz/the-false-positive-tax-a-11-tpfp-analysis-of-eslint-plugin-security-1kkg)

### Inferences
- Для Vite-проєктів харнесу корисне правило: не використовувати `--host` без потреби, не ставити `allowedHosts: true`, не класти секрети у `VITE_*` (їх немає змоги приховати від клієнта). Перевірка могла б бути простим grep за `VITE_.*(SECRET|KEY|TOKEN|PASSWORD)` на pre-push.
- Оскільки CVE Vite стосуються dev-сервера, `npm audit` часто показує їх як dev-залежність; потрібне рішення, чи блокувати на них pre-push (шум).

### Gaps
- Офіційні документи Vite про `VITE_` і безпеку не відкривались. DOMPurify актуальність і версії не перевірено.
- Не перевірено, чи є у Vite 8 зміни default-налаштувань `server.fs`.

## 6. Node (Express, Fastify)

### Takeaway
База: helmet (@fastify/helmet), обмеження швидкості, валідація входу, явний CORS, ліміти тіла, правильний `trust proxy`. Node permission model стабільний для fs/child_process, але мережа (`--allow-net`) лише з Node 25.

### Cited Findings
- OWASP Node.js Security Cheat Sheet: maintained middleware Helmet (Express) або @fastify/helmet (версія під мажор Fastify), express-rate-limit; за reverse proxy задавати `trust proxy` числом хопів або списком, а не `true` (інакше підроблений X-Forwarded-For обходить ліміт); ліміт розміру запиту на проксі — [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html)
- Helmet ставити до решти middleware; CSP тестувати у report-only; тіло обмежувати `express.json({ limit })`; CORS налаштовувати явно; для кількох інстансів rate limit зі сховищем Redis — [nhimg](https://nhimg.org/express-security-guide), [DEV](https://dev.to/securitystefan/owasp-secure-coding-checklist-for-node-express-apis-2026-1505) (вторинні)
- Node permission model: стабільний з v23.5.0/v22.13.0, у Node 24 прапорець `--permission` (замість `--experimental-permission`), обмежує fs, процеси, workers, native addons, WASI; прапорці `--allow-fs-read`, `--allow-fs-write`, `--allow-child-process`, режим audit; `--allow-net` лише з Node 25, стабільність 1.1 за третім джерелом, без фільтра хостів; обмеження: не успадковується воркерами, існуючі file descriptors обходять модель, це рівень рантайму, не ядра — [Node.js docs v24](https://nodejs.org/docs/latest-v24.x/api/permissions.html), [Node.js docs v25](https://nodejs.org/docs/latest-v25.x/api/permissions.html), [nhimg](https://nhimg.org/nodejs-permission-model-guide)
- Джерела не покривають @fastify/rate-limit, zod, SSRF, path traversal, prototype pollution (див. прогалини).

### Inferences
- Для Node-стеку харнесу: правило для Claude (helmet першим, rate limit на auth-маршрути, Zod на кожному вході, `trust proxy` не `true`) дешевше за інструмент; автоматична перевірка можлива лише через Semgrep p/expressjs або кастомний grep (наявність helmet у залежностях).
- `node --permission` доречний у запуску тестів/скриптів як експеримент, але для Express-сервера з БД потрібен `--allow-net` (Node 25+) і широкі fs-дозволи, тож цінність обмежена.

### Gaps
- SSRF, path traversal, prototype pollution: інструменти й правила не досліджено. @fastify/rate-limit, @fastify/helmet версії: не перевірено.
- Zod та інші валідатори: порівняння не робилось.

## 7. Секрети: secretlint чи gitleaks/trufflehog

### Takeaway
Gitleaks швидкий (мілісекунди на diff, один бінарник, MIT) і є типовим pre-commit/CI вибором; TruffleHog повільніший, але перевіряє, чи секрет живий; поради джерел — gitleaks для pre-commit/CI, TruffleHog для періодичного глибокого скану. Порівняння з secretlint у знайдених джерелах немає.

### Cited Findings
- Gitleaks: Go-бінарник, 150+ шаблонів, TOML-конфіг, hook у мілісекундах, без мережі; TruffleHog: сотні детекторів, верифікація живості, повільніший, у pre-commit зазвичай `--only-verified`; ліцензії: Gitleaks MIT, TruffleHog AGPL або комерційна; порада — обидва разом — [appsecsanta](https://appsecsanta.com/secret-scanning-tools/gitleaks-vs-trufflehog), [devsecops.ae](https://devsecops.ae/secrets-scanners-comparison-2026/)
- Shai-Hulud 2.0 сам використовував TruffleHog для крадіжки секретів на машинах розробників — [Lumifi](https://www.lumificyber.com/threat-library/shai-hulud-2-0-npm-worm-second-wave-supply-chain-compromise-of-github-ci-cd/)

### Inferences
- Це зона іншого дослідника (рівень репозиторію); для коду застосунку secretlint з правилом preset-recommend покриває типові ключі, gitleaks додає ширші шаблони та скан історії. Без даних про secretlint відповісти «чи достатньо» не можна.

### Gaps
- Порівняння покриття secretlint з gitleaks/trufflehog не знайдено.

## Зведена таблиця кандидатів

| Інструмент | Хто підтримує / зрілість | Швидкість | FP | Куди підключати | Вердикт (мій) |
|---|---|---|---|---|---|
| Нативні правила oxlint (no-danger, jsx-no-script-url, jsx-no-target-blank, no-eval, no-new-func, no-implied-eval, iframe-missing-sandbox) | Oxc, вже в харнесі | мілісекунди | низький | per-edit, Stop | Увімкнути для oxlint-стеків |
| eslint-plugin-security 4.2.x | eslint-community, 4,3 млн/тиждень, 4.0.0 у лютому 2026 | швидкий (ESLint) | високий у detect-object-injection (README) | per-edit, Stop (ESLint) | Брати без detect-object-injection і detect-non-literal-fs-filename |
| eslint-plugin-no-unsanitized 4.1.5 | Mozilla, ~1,1 млн/тиждень | швидкий | FP з DOMPurify | per-edit (ESLint) | Для React/Next з ESLint; лише DOM sinks |
| @microsoft/eslint-plugin-sdl | архів з 13.08.2026 | | | | Не брати |
| Semgrep CE (p/javascript, p/typescript, p/react, p/nextjs, p/expressjs) | Semgrep; правила за Semgrep Rules License | 10 с до хвилин | 12-28% залежно від бенчмарку | pre-push, CI | Кандидат для CI; не для Stop |
| Opengrep | форк CE, LGPL, cross-file taint | немає даних | немає даних | CI | Перевірити окремо |
| CodeQL | GitHub | десятки хвилин (3-10x Semgrep) | 5-11% (нестабільні цифри) | CI | Лише CI, якщо ліцензія дозволяє |
| npm audit (npm 11+) | npm | секунди + мережа | шум на dev-залежностях | pre-push, CI | Базовий варіант без акаунтів |
| pnpm audit | pnpm 11+ потрібен | | | pre-push, CI | Лише pnpm 11+; на 10 зламаний |
| osv-scanner 2.7.x | Google | немає даних | нижчий для git-залежностей з 2.6 | pre-push, CI | Другий аудит, без акаунту |
| sfw (Socket Firewall Free) | Socket | | | install | Інформувати, не нав'язувати (префікс обов'язковий) |
| Aikido safe-chain | Aikido, AGPL | | | install | Те саме |
| pnpm minimumReleaseAge, allowBuilds, strictDepBuilds, blockExoticSubdeps, trustPolicy | pnpm | нуль | | конфіг, CI-перевірка | Прописати в setup для pnpm |
| npm min-release-age, strict-allow-scripts, allow-git | npm 11.10+ / 12 | нуль | | конфіг | Прописати для npm |
| Gitleaks / TruffleHog | | мс / повільніший | | pre-commit, CI | Поза межами цього завдання |

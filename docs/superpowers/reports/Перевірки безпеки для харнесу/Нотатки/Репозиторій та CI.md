# Репозиторій та CI: перевірки безпеки для малих проєктів на GitHub (станом на грудень 2026)

Примітка щодо обсягу: пошук обмежено ~15 викликами. Не охоплено джерелами: secretlint (порівняння), SBOM/ліцензії (syft, cyclonedx), Nuclei, hadolint, Semgrep у CI докладно, ratchet, SECURITY.md. Це зазначено в розділах "Прогалини".

## 1. Сканування секретів (secretlint, gitleaks, trufflehog, betterleaks, GitHub)

### Takeaway
Gitleaks швидкий і працює офлайн (pre-commit), TruffleHog перевіряє, чи секрет живий (CI/планове сканування). Gitleaks тепер "feature-complete" (лише security-патчі), його автор зробив наступника Betterleaks (дуже молодий, лютий 2026). Власне сканування секретів і push protection GitHub безкоштовні лише для публічних репозиторіїв; для приватних потрібен платний Secret Protection ($19 за активного committer на місяць).

### Cited Findings
- Gitleaks: коміт-скан займає менше секунди на типових diff, мережі не потребує; не перевіряє, чи секрет активний. TruffleHog перевіряє активність (800+ типів за одними джерелами, 700+ за іншими), повільніший через зовнішні виклики API; у pre-commit потрібен `--only-verified`, тож неперевірені кандидати проходять мовчки. Типова порада: gitleaks як швидкий pre-commit/CI-гейт, TruffleHog як планове глибоке сканування. Є і протилежна думка, що в CI TruffleHog зазвичай виграє. — [appsecsanta: Gitleaks vs TruffleHog](https://appsecsanta.com/secret-scanning-tools/gitleaks-vs-trufflehog) (та агрегована підбірка пошуку; вторинні джерела)
- Betterleaks: автор Zach Rice (автор оригінального Gitleaks, тепер Aikido Security); створений 3 лютого 2026, v1.1.1 до 17 березня 2026; MIT; "drop-in" заміна (ті ж прапорці й конфіги); валідація секретів правилами на CEL; виявлення на основі BPE-токенізації (за власними бенчмарками 98.6% recall проти 70.4% в ентропії на CredData); чистий Go без CGO; у 4.2-5.4 раза швидший за Gitleaks (за одним джерелом, власні бенчмарки проєкту). — [Help Net Security](https://www.helpnetsecurity.com/2026/03/19/betterleaks-open-source-secrets-scanner/), [appsecsanta: Betterleaks](https://appsecsanta.com/betterleaks), [BleepingComputer](https://www.bleepingcomputer.com/news/security/betterleaks-a-new-open-source-secrets-scanner-to-replace-gitleaks/)
- README Gitleaks каже, що проєкт feature-complete, далі лише security-патчі; для нових проєктів автор радить Betterleaks. — [Aikido: Gitleaks alternatives](https://www.aikido.dev/blog/gitleaks-alternatives) (переказ у пошуковому підсумку; сам README не відкривався)
- GitHub Secret Protection і Code Security стали окремими продуктами 1 квітня 2025: Secret Protection $19, Code Security $30 за активного committer на місяць (committer, що пушив у репозиторій з увімкненим продуктом за останні 90 днів). Для приватних репозиторіїв потрібна ліцензія; для публічних secret scanning, push protection і code scanning безкоштовні. — [GitHub Changelog 2025-03-04](https://github.blog/changelog/2025-03-04-introducing-github-secret-protection-and-github-code-security/), [GitHub resources](https://resources.github.com/evolving-github-advanced-security/), цифри цін також у [leanopstech](https://leanopstech.com/blog/github-secret-protection-code-security-pricing/)
- "Secret risk assessment": одноразове безкоштовне сканування всіх репозиторіїв організації (Team/Enterprise), GA 2025-08-26; 2 листопада 2026 додано розділення на захищені/незахищені репозиторії; 9 листопада 2026 публічний preview сканування секретів у логах Actions. — [GitHub Changelog 2025-08-26](https://github.blog/changelog/2025-08-26-the-secret-risk-assessment-is-generally-available/), підсумок листопадових оновлень із пошуку (вторинний: [windowsforum](https://windowsforum.com/news/github-risk-assessments-now-flag-findings-in-unprotected-repositories.450622/))
- Локально (мій запуск, не джерело в мережі): gitleaks 8.30.1 стоїть у системі користувача; `gitleaks detect --no-git` на копії ci.yml завершився за ~27 мс, "no leaks found".

### Таблиця кандидатів
| Інструмент | Хто | Зрілість | Ціна | Швидкість | Куди вбудувати | Вердикт |
|---|---|---|---|---|---|---|
| secretlint (вже в харнесі) | Azu (secretlint) | не оцінено джерелами | безкоштовно | не оцінено | pre-commit на staged | залишити; порівняльних даних не знайдено |
| gitleaks | автор передав/втратив контроль, repo у режимі maintenance | зріла, але заморожена | безкоштовно | найшвидший, офлайн | pre-commit, CI, повна історія (open-source скіл) | для історії та CI прийнятно; для нового вибору дивитись Betterleaks |
| betterleaks | Aikido (Zach Rice) | дуже нова (2026), цифри самі від проєкту | безкоштовно (MIT) | заявлено швидший за gitleaks | сумісний з gitleaks CLI/конфігом | кандидат на заміну gitleaks у скілі open-source; перевірити зрілість |
| trufflehog | Truffle Security | зріла | безкоштовно (OSS) | повільніший з верифікацією | CI/планово, одноразово перед публікацією | найкращий для "чи секрет ще живий"; не для pre-commit |
| GitHub secret scanning + push protection | GitHub | зріла | публічні: безкоштовно; приватні: $19/committer/міс | серверна | одноразово через налаштування репо | для публічних проєктів увімкнути обов'язково |

### Inferences
- Для скіла `open-source` (публічність проєкту): після публікації репо стає публічним, тож GitHub secret scanning і push protection стають безкоштовними; їх варто вмикати в тому ж кроці. Для сканування історії до публікації TruffleHog з верифікацією корисніший, бо відділяє живі ключі від мертвих.
- Для приватних проєктів соло-розробника платний Secret Protection ($19/міс) малоймовірно виправданий; pre-commit (secretlint/gitleaks) + CI-скан закривають більшу частину.

### Gaps
- Не знайдено порівняння secretlint з gitleaks/trufflehog за якістю виявлення.
- Незалежних (не від проєкту) бенчмарків Betterleaks не знайдено.
- Точний README Gitleaks про maintenance не перевірявся напряму.

## 2. Захист GitHub Actions

### Takeaway
Практично всі атаки 2025-2026 (tj-actions, reviewdog, Trivy) ішли через змінні теги або `pull_request_target`; захист: закріплення на повні SHA (з Dependabot для оновлень), мінімальні `permissions`, `persist-credentials: false`, статичний аналіз zizmor. Нинішній ci.yml харнесу вже має `permissions: contents: read` і не використовує `pull_request_target`, але не закріплює дії на SHA.

### Cited Findings
- tj-actions/changed-files (CVE-2025-30066): скомпрометований PAT бота, усі теги (v1 до v45.0.7) переписані на шкідливий коміт 0e58ed8, секрети витікали в публічні логи; ймовірне джерело — раніше скомпрометований reviewdog/action-setup@v1 (CVE-2025-30154), 11 березня 2025. Виправлено у v46.0.1. ~218 репозиторіїв із підтвердженим витоком із ~23 000 посилань. — [CISA](https://www.cisa.gov/news-events/alerts/2025/03/18/supply-chain-compromise-third-party-tj-actionschanged-files-cve-2025-30066-and-reviewdogaction), [stephane-robert.info](https://www.stephane-robert.info/en/docs/github-actions/security/supply-chain-attacks/)
- Trivy (березень 2026, CVE-2026-33634, "TeamPCP"): наприкінці лютого бот hackerbot-claw використав помилку `pull_request_target` в робочих процесах Trivy, вкрав PAT; 19 березня 76 із 77 тегів aquasecurity/trivy-action і всі 7 тегів setup-trivy переписані; шкідливий trivy 0.69.4; виток усіх доступних секретів; вікно ~17:00-23:13 UTC; понад 10 000 workflow посилались на trivy-action; CISA KEV 26 березня; паралельно скомпрометовано kics-github-action. Безпечні версії: trivy v0.69.3, trivy-action v0.35.0, setup-trivy v0.2.6. Користувачі, що закріпили trivy-action по SHA, все одно постраждали, бо він викликав setup-trivy за рухомим тегом. — [Wiz](https://www.wiz.io/blog/trivy-compromised-teampcp-supply-chain-attack), [Snyk](https://snyk.io/articles/trivy-github-actions-supply-chain-compromise/), [Upwind](https://www.upwind.io/feed/trivy-supply-chain-incident-github-actions-compromise-breakdown), підсумок також [SafeDep](https://safedep.io/blog/trivy-teampcp-supply-chain-compromise) (деталі в джерелах трохи розходяться: 76/77 чи 75/76 тегів)
- Shai-Hulud: самореплікований npm-черв'як (вересень-листопад 2025, понад 500 пакетів за CISA), друга хвиля 2.0; "Mini Shai-Hulud" (травень 2026) через `pull_request_target`, отруєння кешів pnpm і витяг OIDC-токенів із пам'яті раннера (TanStack, Mistral AI, UiPath). npm додав `min-release-age` у 11.10.0 (лютий 2026); pnpm, yarn, bun мають еквіваленти (pnpm: `minimumReleaseAge`). — [CISA/інші через пошук](https://www.ajayk.sh/blog/github-actions-security-2026-supply-chain/), [Socket](https://socket.dev/blog/hardening-github-actions-against-outside-threats) (вторинні джерела)
- Політика GitHub Actions від 15 серпня 2025: адміністратор може вимагати закріплення на повний SHA (workflow без нього падає) і блокувати конкретні дії/версії префіксом `!`. Вимоги до плану в записі не вказані. — [GitHub Changelog 2025-08-15](https://blog.github.com/changelog/2025-08-15-github-actions-policy-now-supports-blocking-and-sha-pinning-actions/)
- Дорожня карта безпеки Actions 2026 (березень 2026): блок `dependencies:` у workflow із lock-файлом на SHA усіх прямих і транзитивних залежностей; технічний preview наприкінці червня 2026, GA орієнтовно ~6 місяців після березня (тобто потенційно вже навколо вересня-грудня; статус треба перевірити); policy-driven execution у публічному preview з 18 червня 2026; scoped secrets і нативний egress-firewall в early access; OIDC custom property claims GA квітень 2026. Старий проєкт "Immutable Actions", за коментарем у спільноті, схоже, згорнуто, а Immutable Releases не вирішують ту ж проблему. — [GitHub Blog: 2026 roadmap](https://github.blog/news-insights/product-news/whats-coming-to-our-github-actions-2026-security-roadmap/), статус за [adroit.io](https://adroit.io/field-notes/github-actions-supply-chain-security-2026) (вторинне, віком ~4 місяці)
- zizmor: актуальна версія v1.33.1 (22 листопада 2026); 41 аудит, зокрема `artipacked`, `unpinned-uses` (за замовчуванням вимагає SHA), `excessive-permissions`, `dangerous-triggers`, `template-injection`, `cache-poisoning`, `overprovisioned-secrets`, `dependabot-cooldown`, `known-vulnerable-actions`, `impostor-commit`; авто-виправлення для частини (`--fix`); 4 онлайн-аудити (`impostor-commit`, `ref-confusion`, `known-vulnerable-actions`, `stale-action-refs`); lockfile для workflow експериментально з v1.32.0. Для SARIF-завантаження в Code Scanning потрібен GHAS на приватних репо (на публічних безкоштовно); без SARIF можна `--format=github`. Для оновлення піннінгу docs згадують pinact плюс Dependabot/Renovate. — [zizmor audits](https://docs.zizmor.sh/audits/), [zizmor usage](https://docs.zizmor.sh/usage/), [zizmor integrations](https://docs.zizmor.sh/integrations/), підсумок у пошуку (версія/дата)
- harden-runner (StepSecurity): Community-рівень безкоштовний лише для публічних репозиторіїв на GitHub-hosted runner (мережевий моніторинг і egress-фільтрація на Linux); для приватних репо та self-hosted потрібен Enterprise, $16 за contributing developer на місяць, 14 днів пробно. — [StepSecurity pricing](https://www.stepsecurity.io/pricing), [docs](https://docs.stepsecurity.io/github-actions/harden-runner)

### Реальний запуск на ci.yml харнесу (мій локальний запуск, без мережі)
Копія `modules/shared/ci/all/.github/workflows/ci.yml`, zizmor 1.33.1 з `--offline`:
- Звичайний режим: 9 знахідок (3 приглушені), 3 high, 1 medium, 2 low. `--pedantic`: 9 знахідок, з них 1 інформаційна, 3 low, 1 medium, 3 high.
- `unpinned-uses` (error x3): `actions/checkout@v7`, `actions/setup-node@v7`, `astral-sh/setup-uv@v10.4.0` не закріплені на SHA.
- `artipacked` (help): checkout без `persist-credentials: false` (є авто-виправлення).
- `overprovisioned-secrets` (warning): `SECRETS: ${{ toJSON(secrets) }}` у кроці `e2e-secrets` (навмисний фільтр E2E_, але аудит скаржиться на весь контекст secrets).
- `adhoc-packages` (help): `npm install -g pnpm`, `pnpm exec playwright install`, `npx` у run-кроках.
- pedantic-лише: `anonymous-definition` (job без `name`), `concurrency-limits`.
- `actionlint` (actionlint-py 1.7.12.25): без зауважень, код виходу 0.
- Онлайн-аудити (`known-vulnerable-actions`, `impostor-commit`, `stale-action-refs`) у режимі `--offline` не виконувались.

### Таблиця кандидатів
| Інструмент | Хто | Зрілість | Ціна | Швидкість | Куди | Вердикт |
|---|---|---|---|---|---|---|
| zizmor | zizmorcore (Trail of Bits автор William Woodruff) | v1.33.1, активний | безкоштовно (SARIF у приватних лише з GHAS; `--format=github` ні) | секунди | CI-job + `zizmor .github/workflows` у pre-commit/перевірці | високий пріоритет; уже знаходить реальне в ci.yml |
| actionlint | rhysd | зріла | безкоштовно | миттєво | pre-commit/CI | дешево, ловить синтаксис і помилки виразів; ci.yml чистий |
| Закріплення на SHA + Dependabot (github-actions) | GitHub | зріла | безкоштовно | n/a | у ci.yml `uses: x@<sha> # vX`; Dependabot уже оновлює Actions | основна міра проти класу атак tj-actions/Trivy |
| pinact / ratchet | suzuki-shunsuke / sethvargo | не перевірено | безкоштовно | n/a | одноразово/в скілі setup | pinact згаданий у docs zizmor; ratchet не перевірено |
| Політика "require SHA pinning" | GitHub | з серпня 2025 | в записі план не вказано | n/a | налаштування репо | перевірити доступність на Free/приватних |
| harden-runner | StepSecurity | зріла | Free лише публічні; приватні $16/dev | n/a | крок у job | для публічних можна; для приватних не варто |
| `permissions:` мінімальні, `persist-credentials: false` | GitHub | n/a | безкоштовно | n/a | правило в ci.yml | перше: `contents: read` вже є; додати `persist-credentials: false` |

### Inferences
- Найбільший відомий розрив у поточному ci.yml: дії закріплені на теги (`@v7`), а не на SHA. Але приклад Trivy показує, що SHA-піннінг сам не рятує, якщо закріплена дія викликає іншу за рухомим тегом; потрібен також аналіз транзитивних залежностей (дорожня карта lock-файлів це цілить).
- `pull_request_target` не використовується в ci.yml, тож урок Trivy тут застосовний лише як правило для майбутніх workflows (заборонити в правилі/аудиті `dangerous-triggers`).
- Користувач бере всі секрети в JSON (`toJSON(secrets)`) лише щоб відфільтрувати E2E_; zizmor позначає це, хоча фільтрація обмежує те, що потрапляє в середовище тестів.

### Gaps
- Поточний стан GA lock-файлів workflow на грудень 2026 не підтверджено (останнє джерело про статус має вік ~4 місяці).
- Чи доступна політика "require SHA pinning" на GitHub Free для особистих/приватних репо, невідомо.
- ratchet, pin-github-action не досліджено.

## 3. SAST у CI (CodeQL, Semgrep CE, Scorecard)

### Takeaway
CodeQL (і SARIF-завантаження сторонніх інструментів у Code Scanning) для приватних репо потребує платного Code Security ($30/committer/міс). Semgrep CE працює на приватному коді безкоштовно (LGPL-2.1 рушій), без SARIF у GitHub для приватних. Scorecard має конфігурацію для приватних, але вона незграбна.

### Cited Findings
- Code scanning на приватних репозиторіях вимагає ліцензії GitHub Code Security; на публічних безкоштовно. Автономний CodeQL CLI безкоштовний лише для академічних досліджень і open source. — [GitHub Docs: about code scanning](https://docs.github.com/en/code-security/concepts/code-scanning/about-code-scanning), [appsecsanta: CodeQL](https://appsecsanta.com/github-codeql)
- Semgrep CE: рушій LGPL-2.1, можна на приватному коді; правила Semgrep лише для внутрішнього бізнес-використання; міжфайловий taint-аналіз лише в Pro; безкоштовний рівень застосунку Semgrep обмежений 10 репозиторіями і 10 контриб'юторами. Завантаження SARIF сторонніх інструментів: безкоштовно для публічних, потребує Code Security для приватних. — [Konvu: Semgrep vs CodeQL](https://konvu.com/compare/semgrep-vs-codeql), [safeguard.sh](https://safeguard.sh/resources/blog/free-sast-tools-what-is-actually-free) (вторинні)
- OpenSSF Scorecard action: безкоштовна для публічних; для приватних офіційні приклади мають `scorecard-private.yml` без публікації, потрібні додаткові job-рівневі permissions; з v2 для `publish_results: true` потрібен `id-token: write`; джерела розходяться, чи підтримуються приватні репо взагалі (README каже, що так, з обмеженнями). — [ossf/scorecard-action](https://github.com/ossf/scorecard-action), [issue #1248](https://github.com/ossf/scorecard-action/issues/1248)

### Таблиця
| Інструмент | Ціна для приватного репо | Куди | Вердикт |
|---|---|---|---|
| CodeQL default setup | $30/committer/міс (Code Security) | налаштування репо | публічні: так; приватні соло: ні |
| Semgrep CE | безкоштовно, без SARIF в GitHub | CI-job з виводом у лог | розумний безкоштовний варіант, шумність не оцінена |
| Scorecard | безкоштовно, незграбно | CI (рідко, cron) | для публічних має сенс (бейдж); для приватних малокорисний |

### Inferences
- Для скіла `open-source` після публікації CodeQL default setup стає безкоштовним: хороша одноразова дія через налаштування.

### Gaps
- Не перевірено напряму docs Semgrep (рівні, ліцензія правил) і продуктивність/шум на React/Next/Python.
- Чи можна запустити CodeQL default setup через `gh api` — не перевірено.

## 4. Безпека залежностей у CI

### Takeaway
Dependabot alerts і security updates безкоштовні для всіх репо (вмикаються `gh api`). `dependency-review-action` на приватних потребує платного Code Security. У `dependabot.yml` є `cooldown` (з 3-денним типовим для version updates); osv-scanner має v2 reusable workflow (SARIF потребує `security-events: write`).

### Cited Findings
- Вмикання: `gh api -X PUT repos/OWNER/REPO/vulnerability-alerts`; `gh api -X PUT repos/OWNER/REPO/automated-security-fixes`; перевірка `gh api repos/OWNER/REPO --jq '.security_and_analysis.dependabot_security_updates.status'`. Потрібен dependency graph. Alerts і security updates безкоштовні на приватних. У централізованих security configurations прапорець `advanced_security: enabled` вмикає платні продукти (помилка "Not purchased"). — [appsecsanta: Dependabot](https://appsecsanta.com/dependabot), [community #211085](https://github.com/orgs/community/discussions/211085) (вторинне/спільнота)
- `dependency-review-action`: для всіх публічних репо та приватних із Code Security/GHAS; без ліцензії API повертає 403. Перевіряє також ліцензії. — [actions/dependency-review-action](https://github.com/actions/dependency-review-action), [GitHub Docs: dependency review](https://docs.github.com/code-security/supply-chain-security/understanding-your-software-supply-chain/about-dependency-review)
- Dependabot `cooldown`: `default-days`, `semver-major/minor/patch-days`, `include`/`exclude` до 150 залежностей; Dependabot за замовчуванням застосовує 3-денний cooldown для version updates; на security updates cooldown не діє; для Docker/GitHub Actions/Terraform використовувати `default-days`. Приклад з docs (pip): 5/30/7/3. — [GitHub Docs: Dependabot options reference](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference), про 3-денний дефолт: [indieseek](https://indieseek.co/blogs/dependabot-default-cooldown-indie-repo-checklist/) (вторинне, не перевірено в docs напряму)
- zizmor має аудит `dependabot-cooldown` (мінімум 7 днів за замовчуванням, авто-виправлення). — [zizmor audits](https://docs.zizmor.sh/audits/)
- osv-scanner-action v2 (остання v2.7.1 за Marketplace): reusable workflow на рівні job (`osv-scanner-reusable-pr.yml` для PR, `osv-scanner-reusable.yml` для планових), потрібні `actions: read`, `security-events: write`, `contents: read`; `scan-args` не дозволяє `--format`/`--output`. — [OSV-Scanner GitHub Action docs](https://google.github.io/osv-scanner/github-action/), [Marketplace](https://github.com/marketplace/actions/osv-scanner)
- Безкоштовна альтернатива для приватних: проєкт у спільноті використовував cargo-deny та zizmor замість платних перевірок. — [pinxes/fieldnote#48](https://github.com/pinxes/fieldnote/issues/48)
- pnpm/npm: `minimumReleaseAge` (pnpm) і `min-release-age` (npm ≥ 11.10.0) відкладають встановлення свіжих версій (див. розділ 2).

### Inferences
- Dependabot-конфігурація харнесу (npm/pnpm, uv, Actions, щотижня) без `cooldown` отримує лише дефолт; явний `cooldown` та `groups` — дешеве покращення. Місце перевірки: `zizmor` (`dependabot-cooldown`).
- Оскільки osv-scanner SARIF вимагає Code Scanning (платно для приватних), для приватних зручніше запускати CLI з виводом у лог (самостійно перевірити, чи підтримується таблиця виводу в reusable workflow: ні, формат заборонено).

### Gaps
- Не знайдено первинного підтвердження 3-денного дефолту cooldown у docs GitHub.
- Не досліджено grouping security updates і `dependabot.yml` ecosystem-специфіку для uv.

## 5. SBOM і ліцензії, DAST, Docker

### Takeaway
Джерел майже не знайдено (бюджет вичерпано). ZAP baseline пасивний і швидкий, підтримується командою ZAP у Checkmarx; для малих проєктів це радше "сигналізація", ніж аудит.

### Cited Findings
- ZAP: команда залишила OWASP у 2023, у вересні 2024 Checkmarx найняв трьох лідерів проєкту ("ZAP by Checkmarx"), обіцяє залишити безкоштовним і відкритим. `action-baseline` оновлювався 4 грудня 2026; обгортає `zap-baseline.py` (хвилинний spider і пасивне сканування, без реальних атак), підходить для кожного PR, веде GitHub issue з попередженнями. Остання версія у результатах v0.15.0 (24.10.2025), перевірити поточний тег. — [zaproxy на GitHub](https://github.com/zaproxy), [action-baseline README](https://github.com/zaproxy/action-baseline), [bughuntertools](https://bughuntertools.com/articles/automate-zap-scans-github-actions-2026-guide)
- Trivy 2025-2026: див. розділ 2 (березень 2026, CVE-2026-33634); для сканування Docker-образів безпечні версії trivy v0.69.3 / trivy-action v0.35.0 / setup-trivy v0.2.6 і піннінг SHA усередині. — [Wiz](https://www.wiz.io/blog/trivy-compromised-teampcp-supply-chain-attack)

### Inferences
- DAST для React/Next/Node у CI: баланс проти зусиль (старт застосунку, auth) для соло-проєкту слабкий; пасивний baseline ловить переважно відсутні заголовки безпеки.

### Gaps
- SBOM (syft, cyclonedx) і ліцензійні перевірки: у цьому раунді не досліджено.
- Nuclei: не знайдено джерел.
- hadolint: не досліджено.

## 6. Налаштування репозиторію через `gh api`

### Takeaway
Dependabot alerts/security updates безкоштовні всюди; branch protection і rulesets на приватних репо потребують платного плану (Pro/Team), на Free доступні лише для публічних. Secret scanning/push protection/code scanning безкоштовні для публічних і платні для приватних.

### Cited Findings
- Захищені гілки і rulesets: у публічних репо на GitHub Free; у публічних і приватних на Pro, Team, Enterprise Cloud; на приватному репо під Free не працюють. Org-level rulesets лише Team/Enterprise. Для особистого приватного репо на Pro форми налаштувань, за повідомленням у спільноті, попереджають, що правила не діють поки репо не в Team-організації; це розбіжність docs і UI, неофіційне. — [GitHub Docs: managing a branch protection rule](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/managing-a-branch-protection-rule), [community #209198](https://github.com/orgs/community/discussions/209198)
- Dependabot alerts/security updates: див. розділ 4 (`gh api` команди).
- Private vulnerability reporting: у налаштуваннях репо розділ "Private vulnerability reporting"; чи доступний для особистих приватних репо — джерела не підтвердили. Прямого API-ендпоінта в результатах немає. — [dev.to: security settings](https://notes.nakurei.com/en/post/github-repo-security-settings/) (слабке джерело)

### Gaps
- Не підтверджено API-ендпоінт і доступність PVR, secret scanning (`PATCH repos/.../security_and_analysis`) і SECURITY.md.
- Не перевірено, чи ruleset на публічному репо можна задати через `gh api repos/.../rulesets` для Free (рекомендація: перевірити окремо).

## Додаток: коротка карта "що вбудувати де" (для звіту)
- pre-commit: secretlint (є); додати actionlint/zizmor на змінені workflow (швидко, офлайн).
- CI: окремий job із zizmor (`--format=github`), `persist-credentials: false`, закріплення на SHA через Dependabot (github-actions уже є).
- Одноразово `gh api`: vulnerability-alerts, automated-security-fixes; для публічних також secret scanning/push protection, CodeQL default setup.
- Платне для приватних: Secret Protection $19, Code Security $30, harden-runner $16, branch rulesets (Pro/Team).

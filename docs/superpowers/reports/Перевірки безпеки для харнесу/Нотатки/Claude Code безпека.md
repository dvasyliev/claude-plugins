# Claude Code безпека: плагіни, скіли, MCP, хуки (станом на грудень 2026)

Примітка щодо методу: я не відкривав вихідний код `codebase-harness` (modules.json, CLAUDE.md), тож вердикти нижче спираються на опис у завданні. Звірка з `{repo, skill}` та `<name>@<marketplace>` потрібна на етапі впровадження.

## Що є в офіційному маркетплейсі Anthropic і що таке /security-review

### Takeaway
В офіційному маркетплейсі `claude-plugins-official` є три безпекові шари від Anthropic. Це `security-guidance` (хуки під час сесії), `claude-security` (глибокий багатоагентний скан) і вбудована команда `/security-review`. Для PR є ще платний Code Review (лише Team/Enterprise) і GitHub Action `claude-code-security-review`. Для нашого харнесу найкращий кандидат на перший крок: `security-guidance`.

### Cited Findings
- `security-guidance` ставиться через `/plugin install security-guidance@claude-plugins-official`; можна ввімкнути для команди через `enabledPlugins` у `.claude/settings.json` (тоді кожен учасник один раз виконує `claude plugin install ... --scope project`) — [docs: security-guidance](https://code.claude.com/docs/en/security-guidance.md)
- Побудований повністю на хуках: SessionStart (створює venv у `~/.claude/security/` і ставить Claude Agent SDK), UserPromptSubmit (знімок дерева), PostToolUse на Edit/Write/NotebookEdit (патерни), Stop (перевірка diff наприкінці ходу, у фоні), PostToolUse на Bash для `git commit`/`git push` (глибша агентна перевірка) — [docs: security-guidance](https://code.claude.com/docs/en/security-guidance.md)
- Перевірка при кожній правці: рядкове порівняння без моделі, нульова вартість. Патерни: `eval(`, `new Function`, `os.system`, `child_process.exec`, `pickle`, `dangerouslySetInnerHTML`, `.innerHTML =`, `document.write`, правки в `.github/workflows/`. Попередження одноразове на патерн/файл/сесію — [docs: security-guidance](https://code.claude.com/docs/en/security-guidance.md)
- Перевірка наприкінці ходу: окремий виклик Claude з чистим контекстом, до 30 файлів, максимум 3 повтори поспіль; ловить обхід авторизації, IDOR, ін'єкції, SSRF, слабку криптографію. Перевірка комітів: до 20 на годину; не бачить комітів, зроблених користувачем у власному шеллі — [docs: security-guidance](https://code.claude.com/docs/en/security-guidance.md)
- Нічого не блокує: знахідки повертаються Claude як інструкції. Для жорсткого блокування docs радять свій хук або CI — [docs: security-guidance](https://code.claude.com/docs/en/security-guidance.md)
- Вартість: моделі дві перевірки за замовчуванням на Opus; змінні `SECURITY_REVIEW_MODEL`, `SG_AGENTIC_MODEL`; вимикачі `ENABLE_PATTERN_RULES=0`, `ENABLE_STOP_REVIEW=0`, `ENABLE_COMMIT_REVIEW=0`, `ENABLE_CODE_SECURITY_REVIEW=0`, `SECURITY_GUIDANCE_DISABLE=1`. Доступний на всіх планах, окремого ключа не треба (за наявності авторизації Claude Code) — [docs: security-guidance](https://code.claude.com/docs/en/security-guidance.md)
- Налаштування проєкту: `.claude/claude-security-guidance.md` (текст для рев'юера, лише додає), `.claude/security-patterns.yaml|yml|json` (власні regex, до 50 правил; YAML потребує PyYAML, JSON працює завжди) — [docs: security-guidance](https://code.claude.com/docs/en/security-guidance.md)
- Вимоги: Python 3.7+ (для агентного огляду 3.10+), git-репозиторій, на старті pip + мережа. Плагін для Desktop SSH-сесій може не отримати хуки — [docs: security-guidance](https://code.claude.com/docs/en/security-guidance.md)
- `claude-security` (`/plugin install claude-security@claude-plugins-official`): багатоагентний скан репозиторію або diff, незалежна верифікація знахідок, патчі (`git apply`, ніколи автоматично), звіти MD/JSONL/SARIF 2.1.0, `/claude-security:threat-model`, `:attack-surface-analysis`, тріаж чужого SARIF. Може витрачати багато токенів; потрібен платний план або API; Python 3.9+ — [docs: Claude Security plugin](https://code.claude.com/docs/en/claude-security.md)
- У ньому ж є job для GitHub Actions: скан PR, коментар, може блокувати merge, лише GitHub-hosted Linux, потрібен API-ключ або сторонній провайдер (з підпискою не працює). Застереження: у репозиторії, де не всім довіряєш, будь-хто з правом пушу може «спрямувати» скан; на форках за замовчуванням падає; у публічному репо звіт може розкрити вразливість — [docs: Claude Security plugin](https://code.claude.com/docs/en/claude-security.md)
- Окремо є керований продукт Claude Security (Enterprise) — [docs: Claude Security plugin](https://code.claude.com/docs/en/claude-security.md)
- `/security-review` вбудована команда: одноразовий огляд змін поточної гілки; її промпт можна скопіювати в `.claude/commands/security-review.md` і змінити — [GitHub: claude-code-security-review](https://github.com/anthropics/claude-code-security-review); docs зараз описують її як огляд лише змін гілки, а не всього репозиторію — [docs: security-guidance](https://code.claude.com/docs/en/security-guidance.md)
- `anthropics/claude-code-security-review` GitHub Action: 7.3k зірок, MIT, релізів немає (використовується `@main`), 30 комітів. Вхід `claude-api-key` (обов'язковий), `comment-pr`, `exclude-directories`, `claude-model` (за замовчуванням `claude-opus-4-1-20250805`, застаріла назва моделі, варто задавати свою), `claudecode-timeout` (20 хв), `run-every-commit`, `custom-security-scan-instructions`, `false-positive-filtering-instructions`. Приклад у README лише на `pull_request`; про `push` не згадано. Не захищений від prompt injection, лише для довірених PR — [GitHub: claude-code-security-review](https://github.com/anthropics/claude-code-security-review)
- Ціна Action: фіксованої немає, платиш токени API. Оцінки третіх сторін розходяться від ~$0.08 (Sonnet) до ~$0.9-1.8 за скан (Opus); це не офіційні дані — [пошук: огляди](https://repowise.dev/blog/comparisons/claude-code-review-pricing)
- Code Review (керований, GitHub App): Team/Enterprise, не для ZDR/HIPAA/CMEK; рівні Quick/Standard/Deep; за замовчуванням шукає помилки коректності, а не безпеку; одна стороння оцінка $15-25 за PR (не офіційна) — [docs: Code Review](https://code.claude.com/docs/en/code-review.md)
- У маркетплейсі також лежать репозиторій 49.3k зірок; сторінка GitHub не показала список плагінів, тож повного переліку безпекових плагінів я не отримав — [GitHub: claude-plugins-official](https://github.com/anthropics/claude-plugins-official)

### Inferences
- Є дублювання: `security-guidance` (локально) + `claude-security` (глибоко/CI) + `/security-review` (разово) перекриваються. Для харнесу розумно ставити лише `security-guidance`, а `claude-security`/Action згадати як опційні.
- CI-Action на кожен push у main мовчки платний і вимагає API-ключ; для особистих/невеликих репозиторіїв доцільніший ручний `/security-review` або `claude-security`.
- Оскільки `security-guidance` ставить Python-venv і ходить у pip, для Node-проєктів це нова залежність (Python 3.10+); це треба перевірити в модулі.

### Gaps
- Не перевірив, чи `security-guidance` і `claude-security` залежать від наявності git-історії та чи працюють у headless (`-p`) режимі.
- Не знайшов офіційної вартості Action і /security-review; є лише сторонні оцінки.
- Дати останніх релізів плагінів у маркетплейсі не отримав.
- Не знайшов, чи Action підтримує push-тригер офіційно (README показує лише pull_request).

## Сторонні скіли, плагіни та MCP

### Takeaway
Найякісніші сторонні варіанти: Trail of Bits skills (8.7k зірок, багато плагінів, але без бенчмарків точності), Sentry `security-review` (один скіл, порівняння 2026 року хвалить його найбільше), Semgrep Guardian і Snyk Studio (вимагають акаунт), Socket MCP (OAuth), GitGuardian ggshield AI hooks. Для харнесу найлегші в підключенні: `getsentry/skills` (як `{repo, skill}`) і вибрані плагіни Trail of Bits.

### Cited Findings
- trailofbits/skills: 8.7k зірок, 237 комітів; ставиться `/plugin marketplace add trailofbits/skills`, далі `/plugin install <name>@trailofbits`. Для app-безпеки актуальні: static-analysis (CodeQL + Semgrep, SARIF), semgrep-rule-creator, variant-analysis, differential-review, insecure-defaults, sharp-edges, fp-check, supply-chain-risk-auditor (npm/PyPI/Go), agentic-actions-auditor (GitHub Actions з AI-агентами) — [GitHub: trailofbits/skills](https://github.com/trailofbits/skills)
- Інші плагіни там (c-review, rust-review, zeroize-audit, building-secure-contracts, firebase-apk-scanner тощо) не стосуються веб/Node/Python/Electron — [GitHub: trailofbits/skills](https://github.com/trailofbits/skills)
- Snyk називає репозиторій «золотим стандартом» безпекових скілів; Guardian Security зауважує, що репозиторій не публікує precision/recall/false-positive; описи insecure-defaults і differential-review — [Snyk](https://snyk.io/articles/top-claude-skills-cybersecurity-hacking-vulnerability-scanning/), [Guardian](https://guardian.security/blog/trail-of-bits-skills-explained/)
- getsentry/skills `security-review`: шукає експлуатовані вразливості (ін'єкції, XSS, access control, крипто), звітує лише HIGH-confidence, має reference-файли (API, supply chain, Docker, CI/CD тощо); поряд `gha-security-review`, `claude-settings-audit`, `skill-scanner`. Встановлення: `npx skills add getsentry/skills --skill security-review -a claude-code` або marketplace `getsentry/skills` + `sentry-skills@sentry-skills`. Огляд timonweb порівнює 5 безпекових скілів і називає його явним переможцем — [GitHub: getsentry/skills](https://github.com/getsentry/skills), [timonweb](https://timonweb.com/ai/i-checked-5-security-skills-for-claude-code-only-one-is-worth-installing/)
- Semgrep Guardian (`semgrep/guardian`): плагін, що пакує Semgrep MCP + хуки; скан Code, Supply Chain, Secrets; агент перегенеровує код, доки результат не чистий. Встановлення `/plugin marketplace add semgrep/guardian`, `/plugin install semgrep@semgrep-marketplace`, потім логін у Semgrep. 24 зірки, 17 комітів, релізів немає, ліцензія на сторінці не названа — [GitHub: semgrep/guardian](https://github.com/semgrep/guardian)
- Semgrep MCP: хмарний `claude mcp add --transport http semgrep https://semgrep.dev/api/mcp` (OAuth/токен); окремий репозиторій `semgrep/mcp` і PyPI `semgrep-mcp` застарілі, сервер тепер у основному репо (`semgrep mcp`) — [Semgrep docs](https://docs.semgrep.dev/mcp/connect/claude-code)
- Одне стороннє джерело дає ID `semgrep@claude-plugins-official`; офіційно перевірити не вдалося — [developersdigest](https://www.developersdigest.tech/mcp-servers/semgrep)
- Snyk Studio: плагін `snyk/claude-plugin-snyk` ("Secure at Inception"): фонові Snyk-скани після кожної правки; коли Claude завершує відповідь і є нові вразливості, зупинка блокується, показується таблиця; до 3 циклів; команда `/snyk-fix`. Потрібні Snyk CLI (`npm i -g snyk && snyk auth`) і акаунт (free tier працює). MCP-сервер локальний (через CLI), хмарного немає. За замовчуванням для Claude Code тепер підхід на хуках — [Snyk docs / пошук](https://docs.snyk.io/agent-security/agentic-security-with-snyk-studio/getting-started-with-snyk-studio), [GitHub: snyk/claude-plugin-snyk](https://github.com/snyk/claude-plugin-snyk)
- Socket MCP: `claude mcp add --transport http socket-mcp https://mcp.socket.dev/` (OAuth Socket на кожен виклик) або локально з `SOCKET_API_TOKEN` через `npx -y @socketsecurity/mcp@latest`; інструмент `depscore` дає оцінки supply chain/quality/maintenance/vulnerability/license; ~4.7k завантажень на тиждень; є опційний хук, що відхиляє install, коли supply chain score нижчий за 20 — [Socket docs](https://docs.socket.dev/docs/guide-to-socket-mcp), [npm Socket](https://socket.dev/npm/package/@socketsecurity/mcp)
- GitGuardian ggshield AI hooks: PreToolUse сканує читання файлів, shell-команди та MCP-виклики на секрети й блокує; PostToolUse приховує вивід із секретом від моделі (для Bash/читання; для MCP лише сповіщення). Налаштування `ggshield machine setup` або `ggshield install -t claude-code -m global|local`; потрібен акаунт GitGuardian, без автентифікації хук «fail open». Є також окремий GitGuardian MCP (інциденти) — [GitGuardian docs](https://docs.gitguardian.com/endpoint-protection/ai-hooks)

### Inferences
- Секрети вже покриті secretlint у pre-commit і guard.sh; ggshield додає шар «до моделі», але потребує акаунту. Для open-source харнесу без акаунтів це слабкий кандидат за замовчуванням.
- Snyk/Semgrep/Socket MCP потребують акаунту/OAuth, тож їх варто пропонувати лише як опцію з явною згодою. Без акаунту найкраще працюють Trail of Bits, Sentry, `security-guidance`.
- Semgrep Guardian має слабкі ознаки зрілості (24 зірки, без релізів); хмарний Semgrep MCP солідніший, бо від вендора.

### Gaps
- Не перевірив дати останніх релізів Trail of Bits і Sentry skills, зірки getsentry/skills, цін Snyk/Semgrep/Socket.
- Не підтвердив, чи є безкоштовний рівень Semgrep Guardian.
- Не перевіряв skills.sh / skills.lc; кількість установок не отримав.
- OWASP-скіли окремо не досліджені (є лише згадка у Sentry-описі).

## Хуки та пісочниця для безпеки агента

### Takeaway
Anthropic-ний `sandbox` (macOS Seatbelt, Linux bubblewrap) і `permissions.deny` дають головний захист; хуки-блокувальники небезпечних команд мають обмеження (regex не розуміє наміру). Блокувати встановлення нових пакетів найдієвіше через `minimumReleaseAge` у менеджері пакетів та/або Aikido Safe Chain.

### Cited Findings
- Sandbox: вимкнений за замовчуванням, охоплює лише Bash/PowerShell/Monitor та їхні процеси; не охоплює файлові інструменти, MCP, хуки. macOS без встановлень; Linux/WSL2 потребує bubblewrap + socat; нативний Windows не підтримується. Вмикання: `/sandbox` або `"sandbox": {"enabled": true}` — [docs: sandboxing](https://code.claude.com/docs/en/sandboxing.md)
- За замовчуванням читання майже всієї машини, включно з `~/.ssh` та `~/.aws/credentials`, дозволено; запис лише в робочу теку. Рекомендовані налаштування для розробника: `sandbox.enabled`, `filesystem.denyRead: ["~/.ssh","~/.aws"]`, `network.allowedDomains: ["github.com","registry.npmjs.org"]`. Є `credentials.files/envVars` з режимом `deny`/`mask` — [docs: sandboxing](https://code.claude.com/docs/en/sandboxing.md)
- Захищені від запису шляхи: `.claude`, `.claude/hooks`, `.mcp.json`, `.bashrc`/`.zshrc`, `.gitconfig`, `.git/hooks`, `.git/config` — [docs: sandboxing](https://code.claude.com/docs/en/sandboxing.md)
- Для організацій: `failIfUnavailable: true`, `allowUnsandboxedCommands: false`, `allowManagedDomainsOnly`; Claude може повторити команду з `dangerouslyDisableSandbox`, якщо не заборонено; широкі `excludedCommands` дають обхід — [docs: sandboxing](https://code.claude.com/docs/en/sandboxing.md)
- Мережевий trade-off: інструменти, що ігнорують proxy-змінні (ssh, більшість драйверів БД, UDP), не працюють у пісочниці — [docs: sandboxing](https://code.claude.com/docs/en/sandboxing.md)
- Permissions: секрети ховають правилами `Read(./.env)`, `Read(./secrets/**)`; `.claudeignore` не діє. Deny-правила Read/Edit діють на вбудовані інструменти та розпізнані Bash-команди (`cat`, `head`, `tail`, `sed`, `tee`, перенаправлення), але деякі Bash-команди можуть обійти. Deny-правила для Bash (напр. `Bash(rm *)`) зіставляються з текстом команди і «не є межею безпеки»; для мережі docs радять sandbox — [docs: permissions](https://code.claude.com/docs/en/permissions.md), [docs: security](https://code.claude.com/docs/en/security)
- Рішення PreToolUse-хука не обходять deny/ask-правила: збіг з deny блокує навіть коли хук повернув allow — [docs: permissions](https://code.claude.com/docs/en/permissions.md)
- Plan: `permissions.disableBypassPermissionsMode`/`disableAutoMode` = `"disable"` (корисно в managed settings); `permissions.blockReadsOutsideWorkingDirectories` блокує читання домашньої теки — [docs: permissions](https://code.claude.com/docs/en/permissions.md), [docs: sandboxing](https://code.claude.com/docs/en/sandboxing.md)
- Захист від prompt injection у docs: система дозволів, підтвердження мережевих команд, WebFetch через окремий виклик моделі, «fail-closed» зіставлення, виявлення ін'єкції в командах, діалог довіри; жодна система не ідеальна — [docs: security](https://code.claude.com/docs/en/security)
- Хуки для небезпечних команд: PreToolUse + exit 2 блокує виклик навіть у bypassPermissions; готові приклади: `claude-guard-hook` (rm -rf, DROP TABLE, force push), `claude-code-security-guard`, guard-pack (hooks.karanbansal.in), `mattpocock/skills` git-guardrails (блокує push, reset --hard, clean -f тощо). Обмеження: regex не ловить `bash -c '...'`, `git -C . push --force`, подвійні пробіли. Це маленькі репозиторії без підтверджених ознак зрілості — [пошук: огляд](https://dev.to/alexcloudstar/claude-code-hooks-every-event-the-config-format-and-five-working-examples-ef8), [aihero](https://www.aihero.dev/this-hook-stops-claude-code-running-dangerous-git-commands)
- Aikido Safe Chain: безкоштовний, без токенів; локальний проксі перевіряє пакунки npm/PyPI на Aikido Intel до завантаження. Обгортає npm, npx, yarn, pnpm, pnpx, bun, bunx, pip, uv, uvx, poetry, pipx, pdm та інші. Мінімальний вік пакета за замовчуванням 48 год. CI-режим `--ci` (shims). 1.9k зірок; версія 1.5.30; ~464k завантажень на тиждень (npm). У README згадок про AI-агентів немає; маркетинг Aikido називає захист і для агентів — [GitHub: safe-chain](https://github.com/AikidoSec/safe-chain), [npm](https://www.npmjs.com/package/@aikidosec/safe-chain)
- Це глобальний інструмент машини розробника (`npm i -g` + shell aliases), а не те, що харнес може покласти в репозиторій — [GitHub: safe-chain](https://github.com/AikidoSec/safe-chain)
- Мінімальний вік релізу: pnpm `minimumReleaseAge` (з 10.16, вересень 2025; у pnpm 11, квітень 2026, за замовчуванням 1440 хв), npm `min-release-age` (з v11.10.0, вимкнений за замовчуванням, у днях), Yarn 4.10 `npmMinimalAgeGate`. Приклад атаки chalk/debug (вересень 2025) прибрано за ~2.5 год, Shai-Hulud 2.0 (листопад 2025) за ~12 год. Джерело — не первинне; деталі «npm v12» та «Dependabot чекає 3 дні з липня 2026» подає лише один блог, не перевірено — [pnpm blog](https://pnpm.io/blog/2025/12/05/newsroom-npm-supply-chain-security), [lilting.ch](https://lilting.ch/en/articles/pnpm-11-minimum-release-age-default-shai-hulud-defense)
- Slopsquatting: дослідження USENIX Security 2025: 19.7% пакунків, запропонованих у 576k зразків від 16 LLM, вигадані; у 43% повторних запусків ті самі вигадані назви повторюються; у новіших моделей частка нижча (4.6-6.1%). 48.6% вигаданих назв далекі від реальних (Levenshtein ≥ 6), тож детектори тайпосквотингу їх пропускають — [Trend Micro](https://www.trendmicro.com/vinfo/us/security/news/cybercrime-and-digital-threats/slopsquatting-when-ai-agents-hallucinate-malicious-packages), [AgentPatterns](https://www.agentpatterns.ai/security/slopsquatting-hallucinated-package-names/); джерела — агрегатор і вторинні, цифри зі статті USENIX напряму не перевіряв
- Захисти: перевірка існування пакета, lockfile-інсталяції, приватне дзеркало/allowlist, заборона install без ревʼю; MCP-перевірка (Socket тощо) зменшує ризик, але не усуває (за Trend Micro). Є стаття arXiv про отруєння rule-файлів для hallucination-атак (номер 2610.09264 викликає сумнів, не перевірено) — [AgentPatterns](https://www.agentpatterns.ai/security/slopsquatting-hallucinated-package-names/)

### Inferences
- Найдешевший і найнадійніший щит від нових шкідливих пакетів для харнесу: у шаблонах проєктів виставити `minimumReleaseAge` (pnpm) / `min-release-age` (npm), а також `sandbox.network.allowedDomains` і хук на `npm install <новий пакет>` з підтвердженням.
- Dependabot вже є; cooldown для нього теж можна налаштувати в `dependabot.yml` (не перевіряв у цьому дослідженні).
- Готові хуки з GitHub дрібні та обходяться; надійніше мати власний `guard.sh` (вже є) і розширити його, ніж підключати чужий.
- Пісочниця + deny на `~/.ssh`, `~/.aws` — прямий кандидат у шаблон `.claude/settings.json`; але sandbox не покриває Windows і MCP, а `permissions` у settings плагіна не обов'язково розповсюджуються — це треба перевірити в modules.json.

### Gaps
- Не перевірив, чи Anthropic публікує офіційний «рекомендований» список deny для ~/.ssh, ~/.aws (знайшов лише приклад у розділі sandbox та правило `Read(./.env)`).
- Немає даних про інструменти захисту від prompt injection для агентів (окремі продукти); знайшов лише вбудовані заходи Anthropic.
- Реальні кейси зафіксованого slopsquatting з шкодою не шукав; описані лише дослідження.
- Aikido: не підтвердив ліцензію та дату останнього релізу; npm-кількість завантажень з вторинного пошуку.

## Короткі вердикти для харнесу

### Takeaway
Таблиця нижче зведена з вище наведеного; рівень впевненості середній, бо вердикти спираються на мої припущення про модульність харнесу.

### Cited Findings
- Дивись попередні розділи для джерел кожного рядка.

| Кандидат | Підключення | Вартість / акаунт | Вердикт |
|---|---|---|---|
| security-guidance | `security-guidance@claude-plugins-official` | токени Opus для 2 перевірок; без ключів | Брати за замовчуванням (опційно знизити модель) |
| claude-security | `claude-security@claude-plugins-official` | багато токенів; для CI потрібен API-ключ | Лише опція / skill-підказка |
| /security-review | вбудована | токени сесії | Згадати в `feature` skill перед комітом |
| claude-code-security-review Action | `uses: ...@main` + секрет | токени API | Лише опція; не для push у main |
| Trail of Bits (differential-review, insecure-defaults, supply-chain-risk-auditor) | marketplace `trailofbits/skills` | без акаунтів | Вибірково, 2-3 плагіни |
| getsentry security-review | `{repo: getsentry/skills, skill: security-review}` | без акаунтів | Сильний кандидат на скіл |
| Semgrep Guardian / MCP | плагін або хмарний MCP | акаунт Semgrep | Опція |
| Snyk Studio | плагін + CLI | акаунт Snyk (free) | Опція |
| Socket MCP | HTTP MCP | OAuth Socket | Опція для supply chain |
| GitGuardian ggshield hooks | CLI + `ggshield install` | акаунт | Не за замовчуванням (є secretlint) |
| Aikido Safe Chain | глобально на машині | безкоштовно | Рекомендація в README, не модуль |
| minimumReleaseAge / min-release-age | конфіг проєкту | нуль | Брати за замовчуванням |
| sandbox + deny ~/.ssh ~/.aws | `.claude/settings.json` | нуль | Брати за замовчуванням |
| Готові «guard» хуки з GitHub | копіювати | нуль | Не брати; розширити свій `guard.sh` |

### Inferences
- Вердикти — мої оцінки, не фактичні висновки джерел.

### Gaps
- Не зіставлено з реальним modules.json харнесу (не читав), тож ризик дублювання з наявними модулями не перевірено.

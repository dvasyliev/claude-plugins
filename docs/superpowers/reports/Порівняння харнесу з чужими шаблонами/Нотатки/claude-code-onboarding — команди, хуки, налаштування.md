# claude-code-onboarding: команди, хуки, налаштування

Репозиторій: https://github.com/kumaran-is/claude-code-onboarding (клон тільки для читання, нічого не запускалось). Шляхи нижче відносно `https://github.com/kumaran-is/claude-code-onboarding/blob/main/`.

Карта покриття (`Покриття харнесу.md`) на момент завершення не з'явилась. Покриття я перевірив сам: grep по `plugins/codebase-harness/` (`modules.json`, `hooks/`, `skills/`, `modules/shared/core`). Сторонні скіли (Vercel, wshobson, Anthropic) я не відкривав, тому там, де покриття могло б бути в них, стоїть "не перевірено".

## 1. Огляд scope

- Прочитано повністю: `CLAUDE.md`, `.claude/settings.json`, `.mcp.json`, `.claude/mcp-allowlist.txt`, `.claude/mcp-config.sha256`, усі 34 хуки `.claude/hooks/*.sh`, ядро hookify (`config_loader.py`, `rule_engine.py`, `pretooluse.py`, `stop.py`, кінець `userpromptsubmit.py`), 8 файлів `.claude/rules/`, `git-hooks/pre-commit-evaluator.sh`, `blackbox/*`, 4 скрипти в `.claude/scripts/` (`check-context-budget.sh` повністю, три лінтери по голові), workflow `.github/workflows/context-budget-gate.yml`.
- Прочитано частково (чесно): з 84 команд повністю прочитано близько 25 найважливіших (aidlc по структурі, ship, create-pr, pr-risk, ralph-loop, autoresearch, verify, checkpoint, aside, rules-distill, promote-lessons, tdd, review-code, review-pr, validate-changes, debug, брейнсторм-групи, security-*), решту (scaffold-*, weaviate/*, wireframe-група, rag-*) по перших 15-30 рядках, бо вони шаблонні. Не читав: `SKILLS_GUIDE.md` (85 КБ, поза scope), кінець `pre-commit-secrets.sh`, `security-patterns.yaml` після 50 рядка, `posttooluse.py` (такий самий, як `pretooluse.py`), 5 з 7 hookify-правил (по frontmatter).
- Масштаб: 84 команди, 34 хуки + 3 hookify-хуки, 8 rules (71 КБ, усі завжди завантажені, жодного `paths:`), 17 MCP-серверів, 7 hookify-правил.
- Якість у п'яти рядках: ідеї хороші, виконання дуже нерівне. Приблизно половина хуків насправді не доходить до моделі: їхній вивід іде в `systemMessage` (бачить користувач) або в stderr при exit 0 (ніхто не бачить). Усі 7 hookify-правил мертві: поле `value:` ігнорується, а в одному правилі lookbehind змінної довжини, який Python `re` відхиляє. На macOS ламаються `grep -P` і `timeout`. Команди переважно прив'язані до Java/Spring, NestJS, Angular, Flutter, тому для React/Next/Node/Electron/Python придатні лише 15-20 з них.
- Найцінніше: ідея MCP supply-chain guard, перевірка виводу інструментів на секрети і prompt injection, два loop-механізми (ralph, autoresearch), правило "бінарного статусу", аудит розміру always-loaded контексту.
- Найслабше: 8 завжди завантажених rules на 71 КБ (дублюють одне одного), широкий allow-список, MCP з `@latest`, ключ Stripe аргументом командного рядка.

Як дійшов вивід до моделі (перевірено за code.claude.com/docs/en/hooks): `UserPromptSubmit` і `SessionStart` додають stdout у контекст при exit 0. `PreToolUse` exit 2 віддає stderr моделі. `PostToolUse` stdout при exit 0 моделі не бачить, тільки `hookSpecificOutput.additionalContext` або exit 2. `systemMessage` бачить лише користувач. Верхньорівневий `additionalContext` не задокументований.

## 2. Повний інвентар

### 2.1 Хуки (34 `.sh` + hookify)

Колонка "Доходить": чи побачить модель.

| Хук | Подія / matcher | Що робить | Доходить | macOS | Покриття в харнесі | Вердикт |
|---|---|---|---|---|---|---|
| `pre-bash-guard.sh` | PreToolUse Bash | блокує руйнівні команди (rm -rf, force push та інші), 7 правил | так (exit 2) | ок | partial: `hooks/guard.sh` блокує force push, `--no-verify`, `.env`; `rm -rf` і `DROP`, `chmod 777` ні | добре мати |
| `pre-edit-protect-sensitive.sh` | PreToolUse Write/Edit | блокує зміну чутливих файлів | так | ок | partial: `guard.sh` блокує `.env*`, але не lock-файли, ключі, CI | добре мати |
| `pre-prompt-injection.sh` | PreToolUse Bash/Write/Edit/WebFetch | шукає prompt injection в тому, що виконується (10 шаблонів) | так | перевірити `grep -P` | none | важливо (див. 3.2) |
| `pre-unicode-injection.sh` | PreToolUse Edit/Write | невидимі Unicode-символи | так | ок | none | важливо (див. 3.2) |
| `block-raw-scaffold.sh` | PreToolUse Bash | забороняє `npx create-*`, змушує йти через scaffold-команди | так | ок | none, і не потрібно (setup скіл) | не варто |
| `pre-pr-checklist-guard.sh` | PreToolUse Bash | блокує `gh pr create` без чекліста в тілі | так, але через верхньорівневий `decision:block`, форма застаріла для PreToolUse | ок | none | добре мати |
| `pre-bash-disk-guard.sh` | PreToolUse Bash | попередження про малий диск | ні (stderr, exit 0) | `df` ок | none | не варто |
| `pre-edit-env-sync.sh` | PreToolUse Write/Edit | нагадує синхронізувати змінні env | ні (stderr, exit 0) | ок | full: модуль `env-sync` (перевіряє справді, не нагадує) | не варто |
| `scope-monitor.sh` | PreToolUse Write/Edit | заборонені зони, файл задачі, ліміт файлів на сесію | ні (stderr) | ок | none | добре мати (див. 3.7) |
| `pre-lessons-injector.sh` | PreToolUse Agent | кладе `lessons.md` у контекст субагента | так, але в `additionalContext` не в тому форматі, що треба | ок | none | важливо (див. 3.5) |
| `post-edit-format.sh` | PostToolUse Write/Edit | автоформат | n/a | ок | full: `format-lint-file.sh` + prettier/ruff | не варто |
| `post-edit-typecheck.sh` | PostToolUse Write/Edit | tsc / dart analyze | ні (`systemMessage`) | ок | full: Stop-хук `check-all` + tsc/basedpyright, краще (блокує) | не варто |
| `post-edit-secrets-scan.sh` | PostToolUse Write/Edit | секрети в записаному | так (exit 2) | `grep -P`? перевірити | full: secretlint у pre-commit | не варто |
| `post-edit-ai-patterns.sh` | PostToolUse Write/Edit | "AI-патології" в коді (TODO-заглушки, пусті catch) | ні | ок | partial: eslint/ruff правила | не варто |
| `post-edit-dead-code.sh`, `post-edit-hardcoded-config.sh` | PostToolUse Write/Edit, лише Python | мертвий код, захардкоджена конфігурація | ні | ок | full: vulture, deptry, knip, env-sync | не варто |
| `post-mcp-tool-scenario-check.sh` | PostToolUse Write/Edit | нагадує про контракт MCP-інструментів | ні (`systemMessage`) | ок | none | не варто (вузько) |
| `post-changelog-version-guard.sh` | PostToolUse Write/Edit | попереджає про CHANGELOG без версії | так (`hookSpecificOutput.additionalContext`) | ок | full: релізи автоматичні, руками CHANGELOG не правлять | не варто |
| `post-validate-structured-data.sh` | PostToolUse Write/Edit | синтаксис JSON/YAML | ні | ок | partial: prettier падає на битому JSON/YAML | не варто |
| `output-secrets-scanner.sh` | PostToolUse Bash/Read/WebFetch | секрети у виводі інструмента | ні (stderr, exit 0) | ок | none | добре мати, але в такому вигляді безглуздо |
| `output-llm-quota-guard.sh` | PostToolUse Bash | "quota exceeded" у виводі відрізняє від багу коду | так (additionalContext) | ок | none | не варто (вузько) |
| `prompt-secret-scan.sh` | UserPromptSubmit | блокує промпт з секретом | промпт блокується, модель не бачить причини (бачить користувач) | ок | none | добре мати |
| `prompt-correction-detector.sh` | UserPromptSubmit | знаходить "ні, не так" і просить записати урок | так, але поле читає неправильно (`.message`, а не `.prompt`), тож не спрацьовує | ок | partial: `self-improve` робить це в кінці фічі | важливо (ідея, не код; 3.5) |
| `smart-suggest.sh` | UserPromptSubmit | підказує команду/агента за наміром | змішано: частина exit 2, одна гілка additionalContext | ок | none | не варто |
| `prompt-audit-log.sh` | UserPromptSubmit | кожен промпт у `blackbox/audit.md` | n/a (лише лог) | ок | none | не варто (приватні дані в git) |
| `session-start.sh` | SessionStart | вантажить стан, нагадування | так (`hookSpecificOutput.additionalContext`) | ок | full: `hooks/session-start.sh` | не варто |
| `session-claudemd-scan.sh` | SessionStart | injection в CLAUDE.md і `.claude/*.md` | ні (`systemMessage`) | ок | none | добре мати |
| `session-mcp-governance.sh` | SessionStart | MCP tamper guard: sha256 від `.mcp.json` + allowlist | ні (stderr) | `shasum` ок | none | важливо (3.1) |
| `stop-secret-scan.sh` | Stop | секрети в змінених файлах | ні (stderr, exit 0) | ок | full: secretlint | не варто |
| `stop-blackbox-log.sh` | Stop | змінені файли в `blackbox/session-log.md` | n/a | ок | none | не варто |
| `stop-lessons-reminder.sh` | Stop | нагадує про уроки x3 | ні (stderr) | ок | partial: self-improve | не варто |
| `stop-ralph-loop.sh` | Stop | ralph-loop: блокує зупинку і віддає той самий промпт | так (`decision:block`) | потрібен `timeout`? ні, але `sed -i ''` тільки BSD | none | добре мати (3.4) |
| `stop-notify-completion.sh` | Stop | десктопне сповіщення | n/a | `osascript`/`notify-send` | none | не варто |
| `stopfailure-api-error-notice.sh` | StopFailure | пояснює причину помилки API | ні, вивід StopFailure ігнорується | ок | none | не варто (марно) |
| `hookify/hooks/*.py` + `core/` | усі 4 події | правила з YAML-frontmatter у `.claude/hookify.*.local.md` | warn іде в `systemMessage` (модель не бачить), block у Pre/Post дає `permissionDecision:deny` без причини | залежить від `python3` | none | добре мати як ідея, не як код |

### 2.2 Правила (`.claude/rules/`, 8 файлів, 71 КБ, без `paths:`, усі always-loaded)

| Файл | Розмір | Суть | Покриття в харнесі | Вердикт |
|---|---|---|---|---|
| `first-principles.md` | 7 КБ | первинні принципи інженерії (спрощення, власність, "запитай чому") | partial: `~/.claude/CLAUDE.md` користувача і rules харнесу | не варто (загальні слова) |
| `code-standards.md` | 8 КБ | функції до 50 рядків, вкладеність, обробка помилок | partial: eslint/ruff, `file-size` | не варто |
| `lessons.md` | 2 КБ | формат уроків із лічильником `[x1]..[x3]`, ліміт 15 | none | важливо (3.5) |
| `core-behaviors.md` | 10 КБ | поведінка агента: скоуп, питання, чесність | partial: `~/.claude/CLAUDE.md` користувача | не варто |
| `blackbox-policy.md` | 3 КБ | політика журналів у `blackbox/` | none | не варто |
| `skill-triggers.md` | 6 КБ | коли який скіл/агента викликати | none, і для вашого випадку це суть "загального агента" | важливо (3.6) |
| `verification-and-reporting.md` | 8,5 КБ | "не кажи готово без доказу", формат звіту, бінарний статус | partial: Stop-хук `check-all` робить доказ механічно | добре мати (3.3) |
| `leverage-patterns.md` | 26 КБ | рекомендації щодо шаблонів, відновлення після помилок, трiаж серйозності, дерево рішень для запиту на зміну | none | не варто, дуже об'ємно |

Проблема всього набору: 71 КБ приблизно 18 тисяч токенів вантажаться в кожну сесію і в кожного субагента, без `paths:`. Це десять відсотків робочого контексту наперед. Харнес так не робить (rules scoped, є модуль `context-size`).

### 2.3 Налаштування і MCP

| Елемент | Що це | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| `settings.json`: модель sonnet, широкий allow, ask/deny | 11,5 КБ | allow-список надто широкий, hooks по одному matcher'у | partial: харнес мінімальний і через `modules.json` | не варто |
| `settings.json`: `security-guidance` плагін + `security-patterns.yaml` + `claude-security-guidance.md` | кастомні патерни (WebFlux, NestJS `@Public`, Prisma raw) | осмислено, але під їхній стек | partial: модуль `security` і скіл `security-audit` | добре мати як ідея "шаблони загрози на проєкт" |
| `env CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`, `teammateMode: tmux` | експериментальні agent teams | нестабільно | none | не варто |
| `env CLAUDE_BASH_MAINTAIN_PROJECT_WORKING_DIR=1` | cwd не збігає між викликами bash | корисне | none | добре мати |
| `.mcp.json`: 17 серверів, частина `@latest` або без піну, Stripe ключ аргументом з `--tools=all` | великий склад | ризиковано (ланцюг постачання, ключ видно в `ps`) | partial: харнес додає лише context7, next-devtools, chrome-devtools | не варто копіювати, але див. 3.1 |
| `mcp-allowlist.txt`, `mcp-config.sha256` | хеш конфіга і список дозволених серверів | ідея добра, виконання (ніхто не читає stderr) слабке | none | важливо |

### 2.4 Git-хуки, скрипти, CI, blackbox

| Елемент | Що робить | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| `git-hooks/pre-commit-evaluator.sh` | `claude -p` на haiku оцінює diff (6000 символів, поріг 7) перед комітом, `CLAUDE_PRECOMMIT_EVAL=1` | opt-in, відмовляє відкрито (fail open); `timeout 30s` нема на macOS; діфф урізано | none | добре мати як ідея, не рекомендую: повільно, платно, недетерміновано |
| `git-hooks/pre-commit-secrets.sh` | 15 regex, whitelist, bash 3.2 | нормально | full: secretlint | не варто |
| `.claude/scripts/check-context-budget.sh` | рахує вагу always-loaded файлів (CLAUDE.md + rules), порівнює з baseline, `--strict` падає лише при перевищенні ліміту 150k | добре зроблено | partial: `context-size` рахує сесію, не файли | добре мати (3.8) |
| `.github/workflows/context-budget-gate.yml` | запускає скрипт у PR лише коли змінились rules | добре | none | добре мати разом з попереднім |
| `lint-commands.sh`, `lint-agents.sh`, `lint-skills.sh` | лінт frontmatter, дублікати назв/описів, обов'язкові поля | bash 3.2, акуратно | partial: `claude plugin validate` у репозиторії користувача | не варто |
| `blackbox/audit.md`, `session-log.md` | журнали промптів і змінених файлів | порожні | none | не варто |

### 2.5 Команди (84), згруповані

| Група (команди) | Що робить | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| `ship` | чек-лист перед деплоєм: тести, типи, lint, build, audit, секрети, TODO, `.env.example`, localhost, звіт "READY / NOT READY"; вимагає документ-замок `docs/approvals/security-*-<commit>.md` | вживане, але стек-прив'язане (Java, Nest, Angular, Flutter, Python), grep-секрети грубі | partial: `check-all` на Stop і CI, але підсумкового звіту й замка нема | добре мати (3.9) |
| `create-pr`, `pr-risk` | ризик PR за п'ятьма осями (розмір, складність, покриття тестами, залежності, безпека), поділ великих PR, чекліст | оцінки довільні (формули без калібрування), але чекліст "за змінами" корисний | none | добре мати (3.9) |
| `review-code`, `review-pr`, `validate-changes` | паралельний рев'ю агентами за стеком (`review-code`), за концерном (`review-pr`, 6 ролей), LLM-суддя на staged diff | `review-pr` за концернами правильна ідея; `review-code` за стеком суперечить вашому бажанню | none (є вбудований `/code-review`) | `review-pr` важливо як ідея ролей; решта не варто |
| `ralph-loop`, `cancel-ralph` | автономний цикл через Stop-хук, `--verify-cmd`, файл стану `ralph-state.local.md`, 3 спроби і ескалація | продумано, верифікатор окремо від "promise" | none | добре мати (3.4) |
| `autoresearch` | цикл "виміряй метрику, зміни, залишай тільки якщо метрика покращилась, інакше `git reset --hard`" | метрики примітивні (grep `any`, `console.log`), `git reset --hard` небезпечний, `sed -i ''` тільки BSD | none | не варто в такому вигляді |
| `verify`, `test-coverage`, `tdd` | швидка/повна перевірка за стеком, покриття 80% (100% для auth/платежів), RED-GREEN-REFACTOR | дублює `check-all` і `feature` | full: `check-all` + скіл `feature` + vitest/pytest | не варто |
| `debug` | 4 фази "спочатку причина", після 3 невдалих виправлень стоп | сильний протокол | не перевірено (скіл `systematic-debugging` може бути сторонній) | добре мати, якщо немає у стороннього скіла |
| `aside` | відповісти на побічне питання без втрати стану задачі, футер "Back to task" | мінімальна, корисна | none | не варто (вбудований `/btw` і підхід "сторінки") |
| `checkpoint` | іменовані відмітки (git SHA + список файлів) у `.claude/checkpoints.log` | тонка обгортка над git | none (є `/rewind`) | не варто |
| `status-check` | "бінарний" статус: працює / зламано / не реалізовано, без відсотків і "майже" | коротко, добре | none | добре мати (3.3) |
| `brainstorm`, `exploration`, `plan-review` | дивергентний підбір варіантів, адвокат диявола проти плану, структурне ревю плану з confidence-gate (80%, 95% для незворотних) | `exploration` і confidence-gate цікаві | partial: `feature` має spec і plan | добре мати |
| `rules-distill`, `promote-lessons` | піднімає повторні шаблони зі скілів і уроки x3 у rules; чистить `agent-memory` | 4 фільтри промоції (2+ скіли, дійове, ризик, нема в rules) гарні | none | важливо (3.5) |
| `audit-skills` | рубрика 16 критеріїв на скіл/агента, оцінка A-F | перебір, але ідея аудиту якості скілів хороша | none | не варто (ви не пишете десятки скілів) |
| `skill-create` | генерує скіл з git-історії (патерни комітів) | цікава ідея "майнінгу" | none | не варто |
| `update-codemaps` | карти архітектури до 1000 токенів у `docs/CODEMAPS/`, шлюз 30% змін | корисне для субагентів | none | добре мати |
| `doc-generate`, `project-status` | документація з коду, зведення проєкту | загальні | none | не варто |
| `audit-security`, `security-dependencies`, `security-sast`, `security-hardening`, `xss-scan` | OWASP-ревью, "007 Security Score" з 8 доменів, SBOM, bandit/semgrep/eslint-security, оркестрація 4 фаз агентами, Angular-XSS grep; `audit-security` ще викликає `claude-actions-auditor` для workflow з `claude-code-action` | рахунок балів довільний; `xss-scan` Angular-специфічний | partial: скіл `security-audit` і модуль `security` (zizmor, actionlint, аудит пакетів, Claude Security плагін) | не варто; аудит агентних CI-workflow (`claude-code-action`) вже закриває zizmor |
| `hookify`, `hookify-list`, `hookify-configure` | правила-хуки з markdown | у цьому репо правила мертві (див. 3.10) | none | добре мати (ідея) |
| `lint-design-system`, `fixing-accessibility` | токени кольору/відступів/типографіки, a11y-аудит агентом | Flutter і Angular | full для a11y: jsx-a11y, axe, Vercel web-design-guidelines (за вашим же зауваженням) | не варто |
| `branch-cleanup`, `worktree-sync`, `iterate-pr` | чистка гілок, worktree на кожен PR, цикл "CI зелений + рев'ю закрите" | `branch-cleanup` безпечна (захищені гілки, dry-run) | none; але ваші правила "тільки `main`, без гілок і worktree" | не варто (суперечить вашому workflow) |
| `new-project`, `scaffold-*` (angular, flutter, flutter-package, genui, a2ui, google-adk, agentic-ai, nestjs-api, python-api, python-worker, spring-api, alembic-migration, rag-pipeline) | генерація проєктів з "правильним порядком" (`.gitignore` першим) | шаблонні | none; `setup` скіл робить інакше | не варто; Python/Nest сторінки стек-специфічні |
| `add-feature`, `design-architecture`, `design-database` | загальні кроки "ERD, міграції, DTO" | поверхневі | full: `feature` | не варто |
| `rag-design`, `rag-debug`, `rag-review`, `rag-failure-trace`, `rag-eval-init`, `design-vector-schema`, `design-weaviate-collection`, `tune-vector-index`, `migrate-embedding-model` | RAG: ADR, діагностика у 9 шарів, аудит у 8 етапів, golden set, pgvector/HNSW/IVFFlat | глибоко, але це інший домен | none | не варто (поза вашими стеками) |
| `weaviate/*` (8 команд: ask, collections, data, explore, fetch, query, quickstart, search) | обгортки над Weaviate | з офіційного плагіна | none | не варто |
| `backlog`, `research`, `shortlist`, `wireframe`, `sketch-wireframe`, `iterate-wireframe`, `review-wireframe`, `publish-wireframes`, `slides` | "студія продукту": ідея, backlog, MVP, wireframe, Firebase Hosting, слайди | окремий продукт | none | не варто |
| `setup-team-memory` | ставить `claude-mem` (`npx claude-mem install`) і `claude-mem-sync`, workflow GitHub, cron | ідемпотентна, з перевірками, але тягне зовнішній пакет, воркер на `localhost:37777` | none | не варто (supply chain, ваш одиночний сценарій) |
| `aidlc` | 25 КБ: AWS AI-DLC (Inception, Construction, Operations), `aidlc-state.md`, `audit.md`, опт-ін розширення, шаблон `.aidlc-rule-details/` | важка церемонія з обов'язковими схваленнями на кожному етапі | none; ваш `feature` легший | не варто |

## 3. Ідеї, яких немає в харнесі

Відсортовано за вердиктом. "Критично" немає: у харнесі немає дір, що ламають роботу чи відкривають безпеку, яку закривала б ця репа.

### 3.1 MCP supply-chain guard (важливо)

- Що: на SessionStart `session-mcp-governance.sh` рахує sha256 від `.mcp.json` і порівнює з `mcp-config.sha256`, а імена серверів з `mcp-allowlist.txt`. Зміна конфіга чужим коммітом або pull request (клас CVE-2025-54135/54136) видно до початку роботи.
- Якість: ідея сильна, але вивід іде в stderr при exit 0, тож ні модель, ні людина його не побачать. Потрібен `systemMessage` або exit 2.
- Покриття: none. Харнес сам пише `.mcp.json` через модулі (`mcpServers`), тому знає, що мало б бути там.
- Рекомендація: при `setup`/`update` зберігати хеш того, що записав харнес, а на SessionStart порівнювати і показувати користувачу різницю. Для ваших 3 серверів це дешево.

### 3.2 Перевірка тексту на prompt injection і невидимі Unicode (важливо)

- Що: `pre-prompt-injection.sh` (10 шаблонів "ignore previous instructions" у тому, що пишеться/виконується/завантажується через WebFetch), `pre-unicode-injection.sh` (невидимі символи U+200B..U+2064, bidi-змінні), `session-claudemd-scan.sh` (те саме для CLAUDE.md при старті).
- Чому важливо: харнес сам ставить сторонні скіли і правила з GitHub. Стаття SKILL-INJECT показує, що це реальний вектор, а у вас відкритий вхід саме через `setup`.
- Покриття: none. Скіл `security-audit` перевіряє встановлені скіли за аудитами, але не шукає невидимі символи.
- Рекомендація: не копіювати 10 регексів. Додати один PreToolUse-хук на Write/Edit, що відхиляє невидимі символи (exit 2), і одну перевірку в `security-audit` на них у rules/skills. Регекси на "ignore previous" відкинути: легко обійти, багато хибних спрацювань.

### 3.3 Правило "бінарного статусу" і доказу (добре мати)

- Що: `status-check.md` забороняє відсотки, "майже", "в основному", вимагає ✅/❌/🚫. `verification-and-reporting.md` вимагає доказ перед "готово".
- Покриття: partial. Stop-хук `check-all` механічно доводить зелені перевірки, але не регулює мову звіту про "що працює".
- Рекомендація: один абзац у rules харнесу (не окрема команда).

### 3.4 Ralph-loop: цикл до виконання з окремим верифікатором (добре мати)

- Що: Stop-хук читає `.claude/ralph-loop.local.md`, при спробі зупинки віддає той самий промпт з `decision:block`. Дві хороші деталі: `--verify-cmd` (команда має повернути 0, одних слів "готово" мало) і `ralph-state.local.md` (памʼять між ітераціями, ліміт 3 спроби на підзадачу, список "ескальовано людям").
- Покриття: none. Є вбудований `/loop` для інтервалів, але це не "до критерію".
- Нюанс: у вас `check-all` вже блокує зупинку, поки перевірки червоні, тобто частину цього ви маєте. Не міняйте щось, поки немає реальної потреби в багатогодинних запусках.

### 3.5 Конвеєр уроків: детектор виправлень, лічильник x3, інʼєкція в субагентів (важливо)

- Що: `prompt-correction-detector.sh` ловить "ні, не так", `lessons.md` зберігає уроки з лічильником повторів, `promote-lessons` піднімає x3 у rules, `pre-lessons-injector.sh` кладе `lessons.md` у контекст субагента (бо субагенти не успадковують rules і CLAUDE.md).
- Якість: у них детектор читає неправильне поле (`.message`), а інʼєктор не в тому форматі, тобто сама петля не працює. Ідея при цьому правильна, особливо про сліпоту субагентів.
- Покриття: partial. `self-improve` у кінці фічі ловить проблеми харнесу з сесії, але без лічильника повторів і без постійного файлу уроків.
- Рекомендація: не додавати нову машинерію. Перевірити одне: чи отримують субагенти правила харнесу. Якщо ні, це найцінніше з усього розділу (3.6).

### 3.6 Загальний агент знає, який скіл коли викликати: `skill-triggers.md` (важливо)

- Що: 6 КБ таблиці "ситуація → скіл/агент". Для вашого запиту про загальних агентів (implementation, review, design) це готовий прототип: агент не прив'язаний до стека, а таблиця каже, що викликати.
- Покриття: none. Скіли харнесу викликаються через `description`, без явної таблиці.
- Рекомендація: якщо додавати агентів, дати їм у системному промпті не таблицю на 6 КБ, а 5-8 рядків "для задач типу X завантаж скіл Y" і посилання на rules. Таблицю взяти за зразок формату.

### 3.7 scope-monitor: заборонені зони і ліміт файлів на сесію (добре мати)

- Що: PreToolUse на Write/Edit перевіряє заборонені шляхи, необовʼязковий файл задачі, число змінених файлів за сесію.
- Якість: виводить у stderr при exit 0, тобто модель не бачить. Треба exit 2 на заборонені зони.
- Покриття: none; `guard.sh` захищає лише `.env`.
- Рекомендація: розширити `guard.sh` списком шляхів (lock-файли, `.githooks/`, `.github/workflows` без підтвердження) через `harness.json`. Лише якщо були випадки, що агент це чіпав.

### 3.8 Бюджет always-loaded контексту (добре мати)

- Що: `check-context-budget.sh` рахує байти й токени CLAUDE.md і rules без `paths:`, порівнює з baseline, червоний лише при перевищенні 150k символів (файл тоді мовчки перестає вантажитись). GitHub-workflow запускає це на PR, що чіпає rules.
- Покриття: partial. `context-size` попереджає про сесію понад 200K, але не про вагу самих правил.
- Рекомендація: додати в `check` харнесу невелику перевірку "сума always-loaded rules і CLAUDE.md проєкту" з порогом попередження. Корисно, бо харнес сам ставить rules у проєкти. Готовий скрипт не копіювати: bash-залежності, `find` без `-print0`.

### 3.9 PR: ризик за змінами і чекліст "за вмістом" (добре мати)

- Що: `pr-risk`/`create-pr` дають чекліст, який складається за тим, що змінилось: міграція тоді "є rollback?", залежності тоді "ліцензія/CVE?", auth тоді "authz на нових маршрутах?". Оцінка 0-10 з п'яти осей довільна й калібруванню не піддається, а чекліст корисний. `ship` додає "документ-замок": `/ship` не стартує, поки нема `docs/approvals/security-*-<commit>.md`.
- Покриття: none для PR (ви працюєте на `main` без PR, тому і потреби немає). `ship` partial: CI і `check-all`.
- Рекомендація: для вашого одиночного режиму пропустити. Ідея "замок на коміт" цікава лише для команди.

### 3.10 hookify: правила-хуки як markdown (добре мати як ідея)

- Що: `.claude/hookify.*.local.md` з YAML-frontmatter (`event`, `pattern`, `action: warn|block`), що вмикаються без перезапуску. Дає користувачу писати правила "заборонити X" без bash.
- Якість: тут усі 7 правил мертві (`not_contains` з `value:` ігнорується, парсер читає лише `pattern`), `warn` іде в `systemMessage` (модель не бачить), `block` у Pre/Post віддає `deny` без причини. Це офіційний плагін hookify, а не їхній винахід.
- Покриття: none. Для ваших стеків є `guard.sh` і lint-правила.
- Рекомендація: не копіювати. Якщо потрібен гнучкий guard, дописати перелік у `harness.json`.

### 3.11 Пошук секретів у промпті і у виводі інструмента (добре мати)

- Що: `prompt-secret-scan.sh` блокує промпт із ключем (exit 2, повідомлення бачить користувач), `output-secrets-scanner.sh` дивиться на вивід Bash/Read/WebFetch.
- Покриття: partial. Ви блокуєте читання `.env`, і секретлінт на коміт. Секрет, що користувач сам вставив у чат, ви не ловите.
- Рекомендація: один UserPromptSubmit-хук, що блокує промпт із шаблоном ключа (AWS, GitHub, Stripe, `-----BEGIN`). Вивід-сканер без exit 2 нічого не дає, пропустити.

### 3.12 Карти коду для субагентів: `update-codemaps` (добре мати)

- Що: `docs/CODEMAPS/*.md` до 1000 токенів на сервіс, оновлюються лише коли змінилось понад 30% файлів, які карта покриває.
- Покриття: none. Для невеликих проєктів `CLAUDE.md` і структура rules вистачає.
- Рекомендація: пропустити, доки проєкти не стануть монорепо (у `IDEAS.md` це вже в списку).

### 3.13 Документ-аудит `claude-actions-auditor` (не варто)

Аудит workflow з `claude-code-action` (5 кроків) закритий zizmor і actionlint у модулі `security`.

## 4. Де харнес гірший

- Немає захисту від prompt injection у скілах і правилах, які харнес сам встановлює (3.2). Це єдине реальне слабке місце, яке я знайшов.
- Немає перевірки цілісності `.mcp.json` між сесіями (3.1).
- Секрет, вставлений користувачем у промпт, не блокується (3.11).
- Немає механізму постійних уроків із лічильником повторів (3.5), лише розбір в кінці фічі.
- Немає підсумкового звіту "готово/ні" перед пушем у вигляді одного читабельного документа (`ship`); є лише список червоних перевірок від `check-all`.

## 5. Де харнес кращий

- Хуки реально доходять до моделі: `guard.sh` і `check-all` використовують exit 2 і блокують зупинку. У них близько 15 хуків пишуть у `systemMessage` або stderr при exit 0, тобто ефекту нема.
- Один єдиний `hooks.json` з п'яти хуків проти 40 у них. У них 11 PreToolUse і 12 PostToolUse запускаються паралельно на кожен Edit (повільно і шумно).
- Сумісність з macOS: у них `grep -P`, `timeout`, `sed -i ''` (лише BSD, ламається на Linux), у харнесі bash 3.2 перевірено тестами.
- Правила scoped, не завантажуються всі завжди (у них 71 КБ у кожній сесії і кожному субагенті).
- Усе піднімається з `modules.json` і оновлюється командою `update`, в них це десятки ручних файлів, що розходяться між проєктами.
- Перевірки детерміновані (tsc, eslint, vitest, knip, dep-cruiser), а в них `autoresearch` міряє `grep any`, а `validate-changes` питає LLM-суддю.
- Тести самого плагіна (`tests/`), у них лінтери frontmatter, але немає тестів хуків (тому й повно поламаних).
- Безпека `.mcp.json`: у вас лише 3 сервери з пінами, у них 17 з `@latest` і ключ Stripe в аргументах.

## 6. Стек-специфічне (коротко, "потім")

- Java/Spring (не зараз): `security-patterns.yaml` (WebFlux, R2DBC, actuator на публічному порту, `@PreAuthorize`), `scaffold-spring-api`, `ship` для Maven (`./mvnw dependency:check`), `spring-reactive-reviewer`.
- Angular/Flutter/Nest: `xss-scan` (`bypassSecurityTrust*`), `lint-design-system`, hookify `design-*`, `scaffold-*`. Поза вашими стеками.
- RAG і Weaviate (17 команд): окремий домен, брати лише якщо з'явиться проєкт з векторним пошуком.
- Python: `post-edit-dead-code.sh` і `post-edit-hardcoded-config.sh` закриті vulture, deptry, env-sync.

## 7. Висновок: що брати, за пріоритетом

1. Перевірка цілісності `.mcp.json` на SessionStart (3.1), але з видимим виводом. Реалізується в межах `setup`/`update` харнесу.
2. Заборона невидимих Unicode і, окремо, пошук ін'єкцій у скілах, що ставить `setup` (3.2). Один PreToolUse-хук плюс пункт у `security-audit`.
3. Перевірити, чи бачать субагенти rules харнесу, і якщо ні, давати їм короткий блок (3.5, 3.6). Це відповідає вашому запиту про загальних агентів: агент без стека, що знає "коли який скіл".
4. Блокування промпту з секретом (3.11): один UserPromptSubmit-хук.
5. Один абзац "бінарний статус і доказ" у rules (3.3).
6. Перевірка ваги always-loaded rules проєкту (3.8), тільки як попередження.
7. Решту (ralph, scope-monitor, hookify, PR-ризик, codemaps) відкласти, доки не буде конкретного випадку. Усе RAG, wireframe, scaffold, aidlc, team-memory не брати.

Загальна оцінка: репо цінна як каталог ідей, не як код. Копіювати файли не варто: хуки з мертвим виводом, мертві hookify-правила, 71 КБ завжди завантажених правил.

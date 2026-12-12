# claude-spring-boot проти codebase-harness

Джерело: <https://github.com/altmemy/claude-code-templates/tree/main/claude-spring-boot> (клон `--depth 1`, один коміт `89fff11 first commit` від 2026-03-26; нічого не запускалось). Далі `EXT/` = `https://github.com/altmemy/claude-code-templates/blob/main/claude-spring-boot/`. Харнес = [plugins/codebase-harness](../../../../../plugins/codebase-harness/).

Прочитано повністю, рядок за рядком: `CLAUDE.md`, `README.md`, `.claude/settings.json`, 4 хуки, 5 rules, усі 7 агентів, усі 5 скілів і 5 `references/`, `skills/README.md`, `.claude-plugin/plugin.json`, кореневі `README.md` і `README_AR.md`. Перевірено, що в папці **немає**: `tasks/`, `docs/`, `commands/`, `.gitignore`, `.github/`, `settings.local.json`, файла lessons. Харнес: README, CLAUDE.md, IDEAS.md, `hooks/` (hooks.json, guard.sh, session-start.sh, check-all.sh), `plan-execution.md`, `claude-config.md`, `skills/self-improve`, `modules.json`. Окремого файла покриття харнесу ще немає, тому покриття звірено вручну.

## 1. Що це за репо

**Призначення.** Шаблон-заготовка для Spring Boot 4 / Java 25 бекенду: копіюєш папку в новий проєкт, Claude Code генерує застосунок за інструкціями. Це не інсталятор і не перевірка, а набір текстів плюс 4 скрипти. Корінь репо (`claude-code-templates`) має ще два такі шаблони (`claude-ai-frontend`, `claude-flutter`) і в усіх однаковий рекламний рядок "7 agents, 5 skills, 5 rules, 4 hooks"; ставиться копіюванням, sparse checkout або ZIP.

```
claude-spring-boot/
├── CLAUDE.md                  # 90 рядків: 4 workflow-принципи, Gradle, стек, ~20 правил, Security, @README.md
├── README.md                  # таблиці агентів/скілів/хуків/rules; тягнеться через @README.md
├── .claude-plugin/plugin.json # name spring-boot-plugin, v1.0.0, без жодного компонента
└── .claude/
    ├── settings.json          # env + allow/deny + 5 хуків
    ├── agents/   (7 файлів по 6.5-9 КБ)
    ├── hooks/    (auto-format, block-dangerous, session-context, stop-verification)
    ├── rules/    (controllers, services, repositories, security, testing)
    └── skills/   (api-design, data-access, observability, spring-boot-core + 5 references, testing-patterns, README)
```

Важливе про "плагін": `plugin.json` нічого не оголошує, а Claude Code шукає компоненти в корені плагіна (`agents/`, `skills/`, `hooks/`), не в `.claude/`. Тож це працює лише як копія папки, не як `claude plugin install`.

## 2. Повний перелік

### 2.1 Агенти (7), усі в `EXT/.claude/agents/`

Усі сім зроблені за одним шаблоном: "When invoked", чекліст, далі "Communication Protocol" з вигаданим JSON (`requesting_agent`, "query context manager", фальшивий JSON прогресу), "Delivery notification" і "Integration with other agents". Протокол нічого не викликає: жодного "context manager" не існує. Багато тексту дублює перелік стеку з CLAUDE.md.

| Агент | model | Режим | Решта frontmatter |
|---|---|---|---|
| `backend-engineer.md` | sonnet | пише | `tools: Read, Write, Edit, Bash, Glob, Grep`; `maxTurns 100`; `effort high`; `memory: project`; `isolation: worktree`; `skills: spring-boot-core, api-design`; власний PostToolUse-хук `.claude/hooks/auto-format.sh` |
| `database-engineer.md` | sonnet | пише | `maxTurns 80`; worktree; `skills: data-access, spring-boot-core`; той самий format-хук |
| `devops-engineer.md` | sonnet | пише | `maxTurns 80`; worktree; без `skills`; PreToolUse-хук block-dangerous |
| `testing-engineer.md` | opus | пише | `maxTurns 60`; `effort max`; worktree; `skills: testing-patterns, spring-boot-core`; format-хук |
| `code-reviewer.md` | opus | лише читає | `tools: Read, Bash, Glob, Grep`; `disallowedTools: Write, Edit`; `permissionMode: plan`; `maxTurns 50`; `effort max`; `memory: project`; `skills: spring-boot-core, api-design`; шаблон звіту Critical / Important / Smells / Good practices |
| `security-engineer.md` | opus | лише читає | той самий набір обмежень; `skills: spring-boot-core`; шаблон звіту Critical / High / Medium / Passed |
| `performance-engineer.md` | sonnet | лише читає | той самий набір; `skills: spring-boot-core, observability` |

Знахідки по агентах:
- **Суперечність:** `performance-engineer` має `disallowedTools: Write, Edit` і `permissionMode: plan`, а його workflow велить "Implement optimizations". Він фізично не може.
- **Хук у frontmatter агента** (`hooks:`) використовує відносний шлях `.claude/hooks/auto-format.sh`. Агент у worktree запускається з іншої теки, шлях легко не знайдеться; у settings.json цей самий хук стоїть через `$CLAUDE_PROJECT_DIR`. До того ж формат тоді біжить двічі: глобально і в агенті.
- Пороги покриття розходяться (80% в одних агентах, 85% в інших), і ніде не перевіряються.
- `memory: project` увімкнено лише у backend-engineer і code-reviewer.
- Поле `skills:` є **лише в агентів**. Правила й скіли між собою нічим не зв'язані: rules вантажаться за `paths:`, скіли за описом, а агент заздалегідь підтягує потрібні скіли.

### 2.2 Скіли (5) і references (5), усі в `EXT/.claude/skills/`

| Скіл | Розмір | Що в ньому |
|---|---|---|
| `spring-boot-core/SKILL.md` | 16 КБ | core workflow, ~400 рядків шаблонів коду прямо в SKILL.md, MUST DO / MUST NOT DO, таблиця "Reference Guide" з колонкою "When to Load". Сигнатура `handleMethodArgumentNotValid` у шаблоні обрізана на `...` |
| `api-design/SKILL.md` | 9-12 КБ | REST, коди відповідей, пагінація, RFC 9457 |
| `data-access/SKILL.md` | 9-12 КБ | JPA, N+1, проєкції, Flyway |
| `observability/SKILL.md` | 9-12 КБ | Actuator, метрики, структуровані логи, OpenTelemetry |
| `testing-patterns/SKILL.md` | 9-12 КБ | slice-тести, Testcontainers |
| `spring-boot-core/references/` | 5 файлів | `architecture`, `configuration`, `data-access`, `error-handling`, `security`; перекриваються зі SKILL.md, вантажаться за потребою |
| `skills/README.md` | | індекс скілів |

Спільний шаблон скіла: `argument-hint` у frontmatter, секції "When to Use" (тригер-фрази), "Quick Reference", "Checklist". Знахідки: `argument-hint` оголошено, але `$ARGUMENTS` ніде не використовується (поле марне); два скіли (`data-access`, `spring-boot-core/references/data-access.md`) частково повторюють один одного; прогресивне розкриття (`references/` + колонка "When to Load") зроблено лише в одному скілі з п'яти, а решта 4 лишились розгорнутими на 9-12 КБ.

### 2.3 Rules (5), `EXT/.claude/rules/`

`controllers.md`, `services.md`, `repositories.md`, `security.md`, `testing.md`. Кожне має `paths:` frontmatter (glob за іменем файла) і 9-10 коротких пунктів. Компактно, без роздування.

### 2.4 Хуки (4), `EXT/.claude/hooks/`

| Хук | Подія | Що робить | Дефекти |
|---|---|---|---|
| `auto-format.sh` | PostToolUse `Write\|Edit` | `spotlessApply -q` на **весь** проєкт після правки `.java/.kt/.yml/.properties` | `2>/dev/null` ковтає помилки; коментар каже "exit 2 to block", а скрипт завжди `exit 0`; `statusMessage` каже "Checkstyle", хоч це Spotless |
| `block-dangerous.sh` | PreToolUse `Bash` | сирі ERE-регекси по всьому рядку команди: `rm -rf` (`/`, `.`, `*`), форс-пуш у main/master/production, `DROP`/`TRUNCATE`, `flyway clean`, "fork bomb" | `rm -rf /` ловить `rm -rf /tmp/x`, `rm -rf \.` ловить `rm -rf ./build`; форс-регекс не ловить прапор після гілки (`git push origin main --force`); `DROP`/`TRUNCATE` спрацюють у тексті коміт-повідомлення; нема `--no-verify`, нема `git reset --hard`; шаблон `:(){.*}` дивний |
| `session-context.sh` | SessionStart, матчер лише `startup` | гілка, число незакомічених, останній коміт, версії Gradle/Java/Boot, статус Docker; пише `SPRING_PROFILES_ACTIVE` у `$CLAUDE_ENV_FILE`; попереджає про `.env` без `.env.example`, `ddl-auto` create/update, `open-in-view: true` | `grep -oP` лише GNU, на macOS мовчки не працює; `docker info` може заблокувати старт; після `/clear` і `resume` не спрацьовує |
| `stop-verification.sh` | Stop **і** SubagentStop | `./gradlew compileJava -q 2>/dev/null`; при помилці друкує загальне повідомлення й `exit 2` | немає захисту `stop_hook_active`: постійна помилка дає нескінченний цикл блокувань; вивід компілятора прихований, Claude не знає, що ламати. У README-дереві файлів його немає |

### 2.5 settings.json, `EXT/.claude/settings.json`

- `env`: `SPRING_PROFILES_ACTIVE=dev`.
- allow (26): `./gradlew`, `./mvnw`, `gradle`, `java`, `javac`, `docker compose/ps/build/run`, git `status/diff/log/add/commit/branch/checkout/stash/worktree`, `ls`, `cat` трьох build-файлів, `gh pr`, `gh issue`, `curl -s http://localhost:*`.
- deny (8): `rm -rf *`, `git push --force *`, `git reset --hard *`, `Read(.env)`, `Read(.env.*)`, `Read(./secrets/**)`, `Read(**/application-prod.yml)`, `Read(**/application-production.yml)`.
- Хуки: п'ять записів (див. 2.4), усі через `"$CLAUDE_PROJECT_DIR"/.claude/hooks/...` з `timeout` і `statusMessage`. Стоп-хук висить і на `Stop`, і на `SubagentStop`.
- allow дає `git checkout` і `git add`, а deny не має `git clean`, `git push -f` (лише `--force`) і `--no-verify`.

### 2.6 CLAUDE.md, `EXT/CLAUDE.md`

- 4 "Operational Guidelines": Plan Mode Default (3+ кроки), Self-Improvement Loop (`tasks/lessons.md` після кожної правки, читати на старті), Verification Before Done (`./gradlew build`, "staff engineer"), Demand Elegance (збалансовано).
- Core Principles: Simplicity First, No Laziness, Type Safety.
- Build Commands (8), Tech Stack (11 рядків, версії зашиті: Boot 4.0, Java 25, Hibernate 7.1, "Mockito 6"), ~20 Project Rules, блок "Security (non-negotiable)" (7 пунктів), список path-rules, `@README.md`.
- `tasks/lessons.md` згадано, але **не створено**: правило без носія.
- Версії зашиті поруч із "Always use the latest stable versions": суперечність, текст застаріє.
- Маркери `YOU MUST` / `IMPORTANT:` стоять на двох пунктах із двадцяти: корисний приклад, як виділяти критичне, але в решти багато "always".

### 2.7 plugin.json і README

- `.claude-plugin/plugin.json`: `spring-boot-plugin` 1.0.0, без `agents`/`skills`/`hooks`; формально плагін, фактично папка для копіювання.
- `README.md` (6.6 КБ): таблиці агентів, скілів, хуків, rules, стек. Заявляє `settings.local.json` (gitignored), якого немає, і "advanced features". Дерево файлів не має `stop-verification.sh`.
- Корінь: `README.md`, `README_AR.md`: той самий текст двома мовами, три шаблони з однаковим числом "7/5/5/4".

### 2.8 Чого немає

`tasks/` (хоч CLAUDE.md його вимагає), `docs/`, `commands/` (жодної slash-команди), `.github/`, `.gitignore`, `settings.local.json`. Тобто весь "workflow" живе в одному абзаці CLAUDE.md, а не в команді чи скілі.

## 3. Чого немає в codebase-harness

Оцінка: критично / важливо / добре мати / не варто. Перевірено: у харнесі немає каталогу `agents/`, `modules.json` `settings` містить лише `worktree.baseRef` (жодного `permissions`), немає lessons-файла, немає rules про OpenAPI, логування, health-check, Dockerfile. `IDEAS.md` нічого не каже про агентів, хуки безпеки чи журнал уроків.

### 3.1 Стек-агностичні ідеї

| # | Що | Де в зовнішньому репо | Як лягло б у харнес | Цінність |
|---|---|---|---|---|
| A1 | **Власні субагенти з обмеженнями**: read-only рев'юер (`tools` без запису, `disallowedTools: Write, Edit`, `permissionMode: plan`), `maxTurns`, `model` і `effort` за роллю, `isolation: worktree` для тих, що пишуть | шапка `code-reviewer.md`, `security-engineer.md` | Новий `agents/` у плагіні з одним-двома агентами (`code-reviewer`, можливо `security-reviewer`). Зараз [plan-execution.md](../../../../../plugins/codebase-harness/modules/shared/feature-workflow/all/.claude/rules/harness/plan-execution.md) каже "implementers sonnet, final review opus" лише текстом. **Увага:** у плагінних агентів `permissionMode`, `hooks`, `mcpServers` ігноруються (документація sub-agents), тож `disallowedTools` і `tools` лишаються єдиним жорстким обмеженням; `permissionMode: plan` у плагіні не спрацює | **Важливо.** Брати лише frontmatter-ідею, не 8-КБ текст і не вигаданий JSON-протокол |
| A2 | **Шаблон звіту рев'ю** із severity і "Good practices / Passed" | `code-reviewer.md`, `security-engineer.md` | Формат знахідок уже є в `skills/audit/SKILL.md`. Нове лише "що перевірено й гаразд" | **Не варто** окремо; максимум рядок "перевірено й ок" у звіті аудиту |
| A3 | **`tasks/lessons.md`**: після кожної правки користувача дописати правило-урок, читати на старті | `CLAUDE.md` секція 2 | Аналог: `skills/self-improve/`. Він ручний і лагодить сам харнес. Репо навіть не створює файл. Журнал, що читається щоразу, роздуває контекст; глобальний `~/.claude/CLAUDE.md` власника забороняє memory-файли, а правила йдуть у rules | **Не брати.** Лишити `self-improve` |
| A4 | **`permissions.deny` поверх хука** (`Read(.env*)`, `git reset --hard`, `rm -rf`) | `.claude/settings.json` | Харнес не ставить жодного `permissions`. Дублювати guard сенсу мало; нове лише `git reset --hard`/`rm -rf`. Можна через `modules.json` `settings` | **Добре мати**, низький пріоритет |
| A5 | **Блок небезпечних команд ширший за force-push** | `block-dangerous.sh` | [guard.sh](../../../../../plugins/codebase-harness/hooks/guard.sh) блокує force-push, `--no-verify`/`SKIP_VERIFY`/`HUSKY=0`/`core.hooksPath`, секретні `.env`. Не блокує `git reset --hard`, `git clean`, `rm -rf`, `DROP`. У сценарії кількох агентів на `main` `git reset --hard` і `git clean -fdx` знищують чужу незакомічену роботу | **Важливо для `git reset --hard` / `git clean -fd`**; `rm -rf` і SQL: добре мати. Регекси репо хибні (розділ 4), писати у стилі `guard.sh` |
| A6 | Stop-хук "збірка пройшла" | `stop-verification.sh` | Є сильніше: [check-all.sh](../../../../../plugins/codebase-harness/modules/shared/core/all/.claude/hooks/check-all.sh) | не потрібно |
| A7 | SessionStart показує версії та ловить антипатерни конфігу | `session-context.sh` | `session-start.sh` вже має залежності, Node, dev-порт, незакомічені; `env-sync` ловить `.env` без `.env.example` | **Не варто** |
| A8 | **`CLAUDE_ENV_FILE`** для змінних на сесію | `session-context.sh` | Зараз `session-start.sh` лише просить писати `PATH="…:$PATH" <command>`. `CLAUDE_ENV_FILE` дав би це для Bash-команд без підказки | **Добре мати.** Мала чітка перевага |
| A9 | **`hooks:` у frontmatter агента** (формат/блок лише для цього агента) | `backend-engineer.md`, `devops-engineer.md` | Не потрібно: плагінні хуки вже глобальні; у плагінних агентів `hooks:` ігнорується. У репо дублює глобальний хук і має відносний шлях | **Не варто** |
| A10 | **`skills:` у frontmatter агента** (попереднє завантаження скілів) | усі агенти | Корисно лише разом з A1 (рев'юеру одразу стек-rules). Це **підвантажує повний текст** скіла в контекст агента, тож скіли мають бути короткими | **Добре мати**, залежить від A1 |
| A11 | `argument-hint` і "When to Use" з тригер-фразами | `skills/*/SKILL.md` | У харнесі тригери вже в `description`; в самого репо `argument-hint` не використовується | не потрібно |
| A12 | Таблиця "Quick Reference / Red Flags" | `api-design`, `data-access` | Харнес виражає це правилами й лінтером | не варто |
| A13 | Принципи "Plan Mode Default", "Verification Before Done", "Demand Elegance" | `CLAUDE.md` 1, 3, 4 | Покрито сильніше: Stop-хук, `feature` (spec, plan, tests), `~/.claude/CLAUDE.md` "Goal-Driven Execution". "Demand elegance" суперечить "Simplicity First" | не потрібно |
| A14 | allow-список локальних команд | `settings.json` allow | Для цього є скіл `fewer-permission-prompts`; у плагіні allow ризиковано для чужих проєктів | **Не варто** |
| A15 | README оновлювати з версією, `.env.example`, Docker/Compose | `CLAUDE.md` Project Rules | `.env.example` покрито `env-sync`; README і версії `releases` та `commitlint` | частково покрито |
| A16 | **Колонка "When to Load" у таблиці references** (прогресивне розкриття: SKILL.md короткий, деталі в `references/`) | `spring-boot-core/SKILL.md` "Reference Guide" | Харнес уже ділить на `references/` у скілах; правило "SKILL.md короткий" варто мати в [claude-config.md](../../../../../plugins/codebase-harness/modules/shared/core/all/.claude/rules/harness/claude-config.md) (там є заклик читати документацію перед написанням скілів), якщо ще не сказано про розмір | **Добре мати**, перевірити текст claude-config.md |
| A17 | **Теги `YOU MUST` / `IMPORTANT:`** лише на критичних пунктах | `CLAUDE.md` | У харнесі є свій стиль; ідея легка, але це текстова оздоба | не варто |

### 3.2 Лише Spring/Java

| # | Що | Де | Цінність для нинішніх стеків |
|---|---|---|---|
| B1 | Rules на шар із `paths:` | `.claude/rules/*.md` | Механізм харнес уже використовує (`structure-*.md`, `electron.md`). Нічого переносити |
| B2 | Скіли api-design, data-access, observability, testing-patterns, spring-boot-core | `.claude/skills/` | Зміст не переноситься. Ідея: "api-design" (коди відповідей, пагінація, Problem Details) і "observability" (структуровані логи, health, кореляційний ID) для `node` з HTTP-сервером |
| B3 | Docker multi-stage, K8s probes, Actuator, OpenTelemetry | `devops-engineer.md`, `observability` | У харнесі нема модуля Docker/деплою; окремий напрям |
| B4 | Flyway, `ddl-auto=validate`, `open-in-view=false` | `repositories.md`, `CLAUDE.md` | `sqlite` модуль має свій кращий розділ про схему й міграції |
| B5 | Gradle, Spotless, Checkstyle, JaCoCo | `CLAUDE.md`, хуки | Для майбутнього `java` стеку (розділ 6) |
| B6 | OWASP Top 10, Spring Security | `security.md`, `security-engineer.md` | Є `security-nextjs.md`, `security-node.md`, `security-react.md`, `electron.md` |

### 3.3 Підсумок розділу 3

Стек-агностичного варто розглянути три речі: read-only агент-рев'юер із жорсткою забороною запису (A1, разом із A10), розширення `guard.sh` на `git reset --hard` / `git clean -fd` (A5), `CLAUDE_ENV_FILE` для Node-версії (A8). Збіг з `IDEAS.md`: **жодного**.

## 4. Що в codebase-harness описано гірше

- **Агентів немає.** `plan-execution.md` вимагає "implementers sonnet, final review opus" лише текстом; зовнішній репо виражає це frontmatter-полями (`model`, `maxTurns`, `disallowedTools`, `isolation`). Це діра A1.
- **`guard.sh` вужчий:** `git reset --hard`, `git clean -fd`, `rm -rf` не блокує. За охопленням `block-dangerous.sh` ширший, хоч гірший за якістю.
- **Немає `permissions.deny` як другого шару:** усе тримається на одному хуку. Це лише захист від збою хука.
- **Немає довідкових скілів по предметній області** (HTTP API, логування, health) для `node`-сервера: можлива ідея `api-practices`, не дефіцит.

## 5. Що в codebase-harness краще

| Тема | codebase-harness | claude-spring-boot |
|---|---|---|
| **Перевірка в кінці ходу** | [check-all.sh](../../../../../plugins/codebase-harness/modules/shared/core/all/.claude/hooks/check-all.sh): усі `checks` паралельно, лише змінені файли, пропуск без змін, блок один раз на набір помилок, захист `stop_hook_active`, не чекає фонових субагентів, працює у worktree | `stop-verification.sh`: лише `compileJava`, **вивід у `/dev/null`**; без `stop_hook_active` (нескінченний цикл при постійній помилці); висить ще й на `SubagentStop` |
| **Формат/лінт після правки** | [format-lint-file.sh](../../../../../plugins/codebase-harness/hooks/format-lint-file.sh): лише змінений файл | `auto-format.sh`: `spotlessApply` на весь проєкт на кожну правку, помилки ковтає, `exit 0` попри коментар, `statusMessage` каже "Checkstyle" |
| **guard** | [guard.sh](../../../../../plugins/codebase-harness/hooks/guard.sh): розбір команди на частини, відсікання прози (`-m`, heredoc), `&&`/`;`/`\|`, є тести | `block-dangerous.sh`: сирі регекси; `rm -rf /` ловить `rm -rf /tmp/x`; `DROP` спрацює в коміт-повідомленні; форс-прапор після гілки не ловиться; `--no-verify` не блокує |
| **Хуки** | [hooks.json](../../../../../plugins/codebase-harness/hooks/hooks.json) + `run.sh` через плагін, нічого не робить без `harness.json` | копіюються в проєкт; ще й продубльовані у frontmatter агентів (формат двічі, відносний шлях) |
| **SessionStart** | [session-start.sh](../../../../../plugins/codebase-harness/hooks/session-start.sh): `startup\|resume\|clear` | лише `startup`; `grep -oP` (GNU) мовчки не працює на macOS; `docker info` блокує старт |
| **Оновлення та версії** | `/codebase-harness:update`, `releases`, `modules.json`, golden-тести | нічого не оновлює; `plugin.json` без компонентів, усе в `.claude/` |
| **Контекст** | CLAUDE.md/rules <200 рядків, [context-size.sh](../../../../../plugins/codebase-harness/hooks/context-size.sh) | `@README.md` (+6.6 КБ у кожну сесію); `spring-boot-core/SKILL.md` 16 КБ; "constructor injection only" повторено в п'яти місцях; агенти по 7-9 КБ |
| **Вибір, що ставити** | `/codebase-harness:setup`; `audit` для старого коду | все або нічого, один стек |
| **Безпека** | `security`, `security-audit`, `open-source`, secretlint | текстові чеклісти, нічого не запускається |
| **Кілька агентів на main** | [feature-workflow.md](../../../../../plugins/codebase-harness/modules/shared/feature-workflow/all/.claude/rules/harness/feature-workflow.md), `.worktreeinclude` | лише `isolation: worktree` у frontmatter |
| **Spec, план, тести, браузер** | [skills/feature/SKILL.md](../../../../../plugins/codebase-harness/skills/feature/SKILL.md) | "Enter plan mode for ANY non-trivial task" одним рядком; жодної slash-команди |
| **Перевірка тверджень** | `ruff`, `basedpyright`, `tsc`, `knip`, `dependency-cruiser`, пороги | "coverage > 85%" у кількох агентах (де-не-де 80%), ніде не перевіряється |
| **Правило, яке має носія** | `self-improve` реально існує | `tasks/lessons.md` вимагається, але не створений |

Чесне зауваження: `EXT/.claude/rules/*.md` самі по собі добрі: короткі, з `paths:`, без роздування. Те саме, що в харнесі.

## 6. Java/Spring: що взяв би майбутній стек `java`

Власник не користується Java; на випадок, якщо знадобиться:

1. **Rules як основа:** `controllers.md`, `services.md`, `repositories.md`, `security.md`, `testing.md` зі збереженням `paths:` і короткості. Правила, які можна перевірити лінтером ("no field injection", "`@Transactional` не на контролері", "records для DTO", `ddl-auto=validate`), перенести в ArchUnit/Checkstyle, а не лишати текстом.
2. **Інструменти замість побажань:** Spotless, Checkstyle/SpotBugs або Error Prone, JaCoCo з порогом, OWASP Dependency-Check, ArchUnit для меж шарів.
3. **Команди перевірки** у `harness.json` `checks`: `./gradlew spotlessCheck compileJava test`.
4. **З block-dangerous** лише `flyway clean` (єдиний справді стек-специфічний пункт).
5. **Структура:** feature-based пакети збігаються зі [structure.md](../../../../../plugins/codebase-harness/modules/shared/core/all/.claude/rules/harness/structure.md) ("units, не шари").
6. **Скіли:** "testing-patterns" (slice-тести, Testcontainers) і "data-access" (N+1, `@EntityGraph`) перенести в `references/`, а не в 16-КБ SKILL.md.
7. **Не брати:** 7 агентів, "Query context manager" протоколи, `stop-verification.sh`, `session-context.sh`, версії в CLAUDE.md.
8. Додатково: `Dockerfile`/compose, перевірка `application.yml`, розширення `env-sync` на Java.

## 7. Висновок: що взяти

1. **Read-only агент-рев'юер** (A1+A10): `agents/code-reviewer.md` у плагіні з `tools` без запису, `disallowedTools: Write, Edit`, `model: opus`, `maxTurns`, `skills:` зі стек-скілами. `permissionMode` і `hooks` у плагінних агентах ігноруються, на них не покладатися. Текст короткий, без JSON-протоколу; підключити в `plan-execution.md` замість "final review opus" текстом.
2. **Блок `git reset --hard` і `git clean -fd`** у `guard.sh` (A5), у стилі розбору команди, не копіюючи регекси.
3. **`CLAUDE_ENV_FILE` у `session-start.sh`** (A8): `PATH` потрібної Node-версії для Bash-команд.
4. **`permissions.deny`** (A4) через `settings`: страховка на випадок збою хука, низький пріоритет.
5. **Ідея `api-practices` для `node`** (за мотивами `api-design`/`observability`): короткий rule, не 10-КБ скіл.

**Не брати:** 7 агентів у стилі "senior engineer" з вигаданим протоколом, `tasks/lessons.md` (є `self-improve`), `@README.md` у CLAUDE.md, `stop-verification.sh`, `auto-format.sh`, allow-список, версії стеку в CLAUDE.md.

**Рішення щодо Java:** репо підстав для Java-стеку не дає; воно показує, що стек потребує справжніх інструментів (Spotless, ArchUnit, JaCoCo), а не текстових чеклістів.

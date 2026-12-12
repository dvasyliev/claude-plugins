# claude-code-onboarding — скіли

Репозиторій: https://github.com/kumaran-is/claude-code-onboarding, папка `.claude/skills/`. Всі зовнішні шляхи нижче мають префікс `https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/`.

Покриття харнесу оцінено за `plugins/codebase-harness/modules.json` і списком власних скілів і перевірок харнесу. Файлу `Покриття харнесу.md` на момент написання в `Нотатки/` ще не було (є лише `claude-ai-frontend.md`, `claude-spring-boot.md`, `claude-code-onboarding.md`, `Загальні агенти.md`), тож колонка покриття ґрунтується на моєму власному аналізі. Якщо цей файл з'явиться, її варто звірити.

## 1. Огляд scope

- 159 папок скілів (разом із `INTEGRATION.md` і `REFERENCES_TEMPLATE.md`), близько 711 файлів.
- Прочитано повністю: усі 13 ключових загальних скілів (systematic-debugging, verification-before-completion, test-driven-development, subagent-driven-development, plan-mode-review, the-fool, receiving-code-review, writing-skills, feature-forge, codebase-onboarding, multi-agent-brainstorming, decision-frameworks, mental-model-applier) і більшість ADR/ai-* скілів.
- Прочитано перші 60-75 рядків: ~25 вторинних загальних скілів (code-reviewer, security-reviewer, threat-modeling, sast-configuration, silent-failure-hunter, iterate-pr, pr-review, vibe-code-auditor, claude-actions-auditor тощо). Їхні хвости і частина `reference/` лише проглянуті.
- Стек-специфічні скіли: прочитано frontmatter і списки файлів.
- Скрипти (`iterate-pr/scripts`, `browser-testing/scripts/with_server.py`) прочитано лише початок, не запускав: репозиторій чужий і недовірений.
- Загальна картина:
  - Приблизно третина скілів стек-специфічна (Java, NestJS, Angular, Flutter, three.js, GCP, App Store).
  - Більшість процесних скілів є копіями або розвитком `obra/superpowers`, а це вже ставить харнес (модуль `feature-workflow`). Для них цінні тільки локальні доповнення.
  - Оригінальне в автора: набір `ai-*`, `silent-failure-hunter`, `vibe-code-auditor`, `code-explainer`, доповнення до SDD (handoff-теги, цикл із лімітом), `plan-mode-review`, `reference/claude-config-security.md`.
  - Скіли написані як чеклісти в єдиному шаблоні (Iron Law, `metadata.triggers`, `related-skills`, `last-reviewed`), тестів на скіли немає.
  - Є висячі посилання: скіли посилаються на `leverage-patterns.md`, `core-behaviors.md`, `code-standards.md`, `docs/plans/TEMPLATE.md`, які існують лише в цьому репозиторії, і на 42 іменовані агенти.

### Походження (за frontmatter, ліцензіями, формулюваннями)

| Походження | Скіли |
|---|---|
| obra/superpowers + локальні розширення | systematic-debugging, verification-before-completion, test-driven-development, subagent-driven-development, receiving-code-review, writing-skills |
| getsentry/skills | iterate-pr |
| Jeffallan/claude-skills (MIT) | feature-forge |
| antigravity-awesome-skills | typescript-advanced-types, typescript-expert, typescript-pro, accessibility-audit |
| ClawForge | clean-code |
| "community (adapted)" | fixing-motion-performance, flutter-animations, tailwind-patterns, ui-ux-pro-max, ui-visual-validator, web-performance-optimization |
| anthropics/skills адаптовано | mcp-builder, frontend-design (з DFII), `browser-testing/scripts/with_server.py` (з webapp-testing) |
| vercel-labs | web-design-guidelines |
| Supabase | postgres-best-practices |
| Weaviate | weaviate, weaviate-cookbooks |
| Google/Flutter | a2ui-angular (google/A2UI), flutter-genui (flutter/genui) |
| Схоже на wshobson/agents | architecture-decision-records, workflow-orchestration-patterns, python-testing-patterns, sql-optimization-patterns, openapi-spec-generation |
| Схоже на Trail of Bits | claude-actions-auditor |
| AgentShield (affaan-m) | `security-reviewer/reference/claude-config-security.md` |
| Імовірно оригінальні | ai-playbook, ai-decision-record, ai-launch-check, ai-incident-response, ai-audit, silent-failure-hunter, vibe-code-auditor, code-explainer, plan-mode-review, INTEGRATION.md |

Походження визначено за непрямими ознаками, без перевірки історії файлів: де написано "схоже на", це припущення.

## 2. Повний інвентар

Позначки покриття: немає / часткове / повне. Власне = харнес сам; чуже = встановлює сторонній плагін чи скіл.

### 2.1 Налагодження, верифікація, тести

| Скіл | Що це і як працює | Якість | Покриття в харнесі | Вердикт |
|---|---|---|---|---|
| [systematic-debugging](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/systematic-debugging/SKILL.md) | Копія superpowers: 4 фази, "без кореня не чинити". Додано виявлення відсутності прогресу в циклі виправлень (повтор нормалізованої помилки, ping-pong правок, повтор стратегії, застій верифікатора). | Висока | Повне для основи (чуже: superpowers). Часткове для no-progress (немає). | Основа не потрібна. No-progress: добре мати |
| [verification-before-completion](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/verification-before-completion/SKILL.md) | Копія superpowers: не казати "готово" без свіжої перевірки. | Висока | Повне (чуже: superpowers; власне: Stop-гейт `check-all.sh`, який змушує реально запускати перевірки) | Не варто |
| [test-driven-development](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/test-driven-development/SKILL.md) | Копія superpowers: червоний, зелений, рефакторинг. | Висока | Повне (чуже: superpowers) | Не варто |
| [browser-testing](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/browser-testing/SKILL.md) | Playwright-перевірка UI, скрипт `with_server.py` піднімає dev-сервер на час тесту і гасить його. | Середня | Часткове (чуже: `playwright-cli`; власне: крок "перевірка в браузері" у `feature`). Життєвого циклу сервера немає. | Добре мати (тільки `with_server`) |
| [error-detective](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/error-detective/SKILL.md) | Пошук кореня помилки в логах і трасах. | Середня | Часткове (superpowers debugging) | Не варто |
| [silent-failure-hunter](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/silent-failure-hunter/SKILL.md) | Окремий прохід по коду: проковтнуті помилки, порожні `catch`, fallback, що маскує збій. | Хороша, оригінальна | Немає (guard і лінтери ловлять частину порожніх `catch` синтаксично, не семантично) | Добре мати |
| [mcp-tool-validator](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/mcp-tool-validator/SKILL.md) | Перевірка MCP-інструментів. | Середня | Немає | Не варто (вузьке) |

### 2.2 Планування, воркфлоу, оркестрація

| Скіл | Що це і як працює | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| [subagent-driven-development](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/subagent-driven-development/SKILL.md) | Копія superpowers (Implementer, Spec Reviewer, Quality Reviewer) плюс: перевірка плану перед стартом (розмір PR, поле rollback), handoff-теги в HTML-коментарях, режим "лише дослідження" з `/clear`, ліміт 3 ітерації, далі ескалація. | Висока | Основа повне (чуже: superpowers). Доповнення немає. | Доповнення: добре мати (handoff-теги і ліміт 3) |
| [plan-mode-review](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/plan-mode-review/SKILL.md) | Рев'ю плану перед кодом: Phase 0 самоперевірка, ворота впевненості (4 виміри, поріг 80, для незворотних 95), ворота готовності до продакшну (радіус ураження, rollback, міграція), необов'язкові дебати. | Хороша | Часткове (superpowers brainstorming/writing-plans; власне: у `feature` є спека і план, без воріт) | Добре мати (ворота) |
| [feature-forge](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/feature-forge/SKILL.md) | Jeffallan: збір вимог, user stories, EARS-специфікація. | Середня | Повне (власне: `feature`; чуже: superpowers brainstorming) | Не варто |
| [parallel-agents](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/parallel-agents/SKILL.md) | Коли й як паралелити субагентів. | Середня | Повне (чуже: superpowers dispatching-parallel-agents) | Не варто |
| [multi-agent-brainstorming](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/multi-agent-brainstorming/SKILL.md) | 5 ролей (автор, скептик, обмежувач, захисник користувача, арбітр) для рев'ю дизайну. | Середня | Часткове (superpowers brainstorming) | Не варто (важке, багато токенів) |
| [multi-agent-patterns](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/multi-agent-patterns/SKILL.md) | Патерни оркестрації агентів. | Середня | Часткове | Не варто |
| [workflow-orchestration-patterns](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/workflow-orchestration-patterns/SKILL.md) | Temporal (довгі воркфлоу в застосунку). Не про воркфлоу Claude. | Середня | Не стосується | Не варто |
| [INTEGRATION.md](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/INTEGRATION.md) | Матриця залежностей скілів і стандартні послідовності (нова фіча: plan-mode-review, стековий скіл, code-reviewer, security-reviewer). | Корисна ідея | Часткове (`feature` сам зшиває кроки; матриці немає) | Добре мати |
| [codebase-onboarding](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/codebase-onboarding/SKILL.md) | Огляд незнайомого коду: структура, точки входу, документ для нових людей. | Середня | Часткове (`setup` вивчає проєкт; окремого скіла "поясни код" немає) | Не варто |
| [writing-skills](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/writing-skills/SKILL.md) | Копія superpowers. | Висока | Повне (чуже: superpowers) | Не варто |
| [skill-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/skill-reviewer/SKILL.md) | Рев'ю скілів за чеклістом. | Середня | Часткове (власне: `tasks/skills-audit.mjs`, `skill-usage.mjs`, security-audit сторонніх скілів) | Не варто (харнес краще) |

### 2.3 Рев'ю коду і PR

| Скіл | Що це і як працює | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| [code-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/code-reviewer/SKILL.md) | Загальний чекліст рев'ю. | Середня | Часткове (чуже: superpowers requesting-code-review; вбудований `/code-review`) | Не варто |
| [receiving-code-review](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/receiving-code-review/SKILL.md) | Копія superpowers. | Висока | Повне (чуже) | Не варто |
| [architect-review](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/architect-review/SKILL.md) | Архітектурне рев'ю: межі, зв'язність. | Середня | Часткове | Не варто |
| [code-simplifier](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/code-simplifier/SKILL.md), [dedup-code-agent](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/dedup-code-agent/SKILL.md), [comment-analyzer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/comment-analyzer/SKILL.md) | Спрощення, дублікати, застарілі коментарі. | Середня | Часткове (вбудований `/simplify`, правила "без мертвого коду") | Не варто |
| [vibe-code-auditor](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/vibe-code-auditor/SKILL.md) | Аудит коду, написаного ШІ: вигадані імпорти й неіснуючі API, зайві абстракції. | Середня | Часткове (чуже: context7 звіряє API з документацією; власне: `format-lint-file.sh` і типізація ловлять неіснуючі імпорти) | Добре мати (низький пріоритет) |
| [iterate-pr](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/iterate-pr/SKILL.md) | getsentry: цикл "зафіксувати, запушити, чекати CI, виправити", шкала LOGAF, скрипт `fetch_pr_checks.py` (обгортка над `gh`). | Хороша | Немає, але харнес працює на `main` без PR | Не варто |
| [pr-review](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/pr-review/SKILL.md), [changelog-generator](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/changelog-generator/SKILL.md) | Рев'ю PR, генерація changelog. | Середня | Повне для changelog (власне: `scripts/release.mjs`, commitlint) | Не варто |
| [clean-code](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/clean-code/SKILL.md) | ClawForge: загальні правила чистого коду. | Низька | Повне (власне: правила й лінтери модулів) | Не варто |

### 2.4 Безпека

| Скіл | Що це і як працює | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| [security-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/security-reviewer/SKILL.md) + [reference/claude-config-security.md](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/security-reviewer/reference/claude-config-security.md) | Рев'ю безпеки коду (OWASP) і окремо чекліст безпеки конфігурації `.claude/`: `settings.json` allow/deny, хуки, агенти, MCP (адаптовано з AgentShield, 253 рядки). | Хороша | Код: повне (чуже: `claude-security`; власне: `guard.sh`, secretlint, zizmor). Конфіг `.claude/`: немає, `security-audit` перевіряє сторонні скіли і workflows, але не `settings.json`, свої хуки й MCP. | Конфіг: важливо |
| [claude-actions-auditor](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/claude-actions-auditor/SKILL.md) | Аудит workflow з `anthropics/claude-code-action`: 4 вектори атаки, список відмовок, які не приймати. | Хороша, вузька | Часткове (власне: zizmor не знає специфіки claude-code-action) | Добре мати (лише для проєктів із цим action) |
| [threat-modeling](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/threat-modeling/SKILL.md), [sast-configuration](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/sast-configuration/SKILL.md) | STRIDE-моделювання загроз, налаштування SAST. | Середня | Часткове (чуже: `claude-security`; власне: лінтерні правила безпеки) | Не варто |
| [rag-security-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/rag-security-reviewer/SKILL.md), [flutter-security-expert](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/flutter-security-expert/SKILL.md) | Безпека RAG і Flutter. | Середня | Стек-специфічне | Не варто |

### 2.5 Архітектура, рішення, документація

| Скіл | Що це і як працює | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| [architecture-decision-records](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/architecture-decision-records/SKILL.md) | ADR: коли писати (неявні тригери: вибір бібліотеки, зміна схеми), шаблони Y-statement, MADR, RFC, життєвий цикл. | Хороша | Немає (власне: скіл `libraries` фіксує вибір бібліотек у правилі, але не журнал рішень; спеки живуть у `docs/superpowers/specs/`) | Добре мати |
| [architecture-design](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/architecture-design/SKILL.md), [ddd-architect](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ddd-architect/SKILL.md), [api-design-principles](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/api-design-principles/SKILL.md), [openapi-spec-generation](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/openapi-spec-generation/SKILL.md) | Загальні архітектурні поради, DDD, дизайн API. | Середня | Часткове (superpowers brainstorming) | Не варто |
| [documentation-generation](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/documentation-generation/SKILL.md), [code-explainer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/code-explainer/SKILL.md) | Генерація документації, пояснення коду. | Середня | Часткове | Не варто |
| [decision-frameworks](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/decision-frameworks/SKILL.md), [mental-model-applier](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/mental-model-applier/SKILL.md), [second-order-thinker](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/second-order-thinker/SKILL.md), [the-fool](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/the-fool/SKILL.md), [titan-methodology](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/titan-methodology/SKILL.md), [domain-finder](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/domain-finder/SKILL.md) | Загальні рамки мислення (SWOT, ментальні моделі, адвокат диявола). | Низька: загальні тексти без прив'язки до коду | Немає, але й користі мало | Не варто |

### 2.6 Керування AI-функціями (LLM у продукті)

| Скіл | Що це і як працює | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| [ai-playbook](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ai-playbook/SKILL.md) | Вхід у набір: коли яку з `ai-*` викликати. | Середня | Немає | Добре мати (як модуль) |
| [ai-decision-record](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ai-decision-record/SKILL.md) | Запис рішення про AI-функцію: модель, дані, ризики, оцінка. | Середня | Немає | Добре мати (як модуль) |
| [ai-launch-check](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ai-launch-check/SKILL.md) | Чекліст перед запуском AI-функції. | Середня | Немає | Добре мати (як модуль) |
| [ai-incident-response](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ai-incident-response/SKILL.md) | Реакція на інцидент із AI-функцією за стадіями. | Середня | Немає | Добре мати (як модуль) |
| [ai-audit](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ai-audit/SKILL.md) | Аудит наявної AI-функції за фазами. | Середня | Немає | Добре мати (як модуль) |

### 2.7 Фронтенд і UI (загальне)

| Скіл | Що це і як працює | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| [frontend-design](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/frontend-design/SKILL.md) | Адаптація anthropics `frontend-design` з індексом DFII. | Середня | Повне (чуже: модуль `react-practices` ставить `frontend-design`) | Не варто |
| [web-design-guidelines](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/web-design-guidelines/SKILL.md) | Копія vercel-labs. | Висока | Повне (чуже: `react-practices`) | Не варто |
| [accessibility-audit](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/accessibility-audit/SKILL.md), [fixing-accessibility](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/fixing-accessibility/SKILL.md) | Доступність: WCAG-чеклісти. | Середня | Часткове (чуже: web-design-guidelines торкається a11y; власне: лінтери) | Не варто |
| [ui-visual-validator](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ui-visual-validator/SKILL.md), [design-system](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/design-system/SKILL.md), [ui-standards-tokens](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ui-standards-tokens/SKILL.md), [ui-ux-pro-max](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ui-ux-pro-max/SKILL.md), [web-performance-optimization](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/web-performance-optimization/SKILL.md), [fixing-motion-performance](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/fixing-motion-performance/SKILL.md) | Візуальна перевірка, токени, продуктивність. | Середня, переважно текстові чеклісти | Часткове (власне: перевірка розмірів і відступів елементів у `feature`, чуже: `playwright-cli`) | Не варто (харнес вимірює, а не радить) |

### 2.8 Інше загальне

| Скіл | Що це | Покриття | Вердикт |
|---|---|---|---|
| [mcp-builder](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/mcp-builder/SKILL.md) | Адаптація anthropics: як писати MCP-сервери. | Стороннє, не стосується завдань харнесу | Не варто |
| [docker](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/docker/SKILL.md), [deployment-ci-cd](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/deployment-ci-cd/SKILL.md) | Контейнери, CI/CD, перевірка деплою після злиття через `gh run list`. | Часткове (власне: workflows із zizmor, dependency-updates). Деплой-перевірка не підходить: харнес працює на `main` без PR. | Не варто |

## 3. Ідеї, яких немає в харнесі

Відсортовано за вердиктом. "Критично" немає: жодна прогалина не ламає роботу і не є дірою в безпеці харнесу.

### Важливо

**3.1. Аудит безпеки конфігурації `.claude/`** ([reference/claude-config-security.md](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/security-reviewer/reference/claude-config-security.md))
- Що це: чекліст на 253 рядки, адаптований з AgentShield. Дивиться на `settings.json` (занадто широкі `allow`, відсутні `deny` для `.env`, `curl | sh`), хуки (ін'єкція через ненадійний ввід, мережеві виклики), опис агентів і підключені MCP-сервери (ненадійні джерела, секрети в `env`).
- Покриття: часткове. `security-audit` харнесу перевіряє залежності, workflows, сторонні скіли і лінтерні правила, але не саму конфігурацію Claude Code проєкту. `guard.sh` захищає під час роботи, а не аудитує налаштування.
- Чому важливо: харнес сам пише в `.claude/settings.json` і ставить хуки, тож перевірка, що результат не відкриває дірок, логічно належить до його `security-audit`. Реалізація: один крок у скілі, без нового скіла.

**3.2. Виявлення відсутності прогресу в циклі виправлень** (в [systematic-debugging](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/systematic-debugging/SKILL.md))
- Що це: агент у циклі "виправив, запустив, знову впало" сам ловить чотири ознаки: та сама помилка після нормалізації (прибрати номери рядків і шляхи), правки туди-сюди в тому самому файлі, повтор тієї самої стратегії, застій вимірюваного результату. Після цього зупиняється й міняє підхід або питає.
- Покриття: часткове. superpowers дає "після 3 невдач переглянь архітектуру", але механічних ознак немає. Stop-гейт `check-all.sh` зупиняє "готово" без перевірки, але не зациклення.
- Чому важливо: зациклення спалює токени і гроші, `session-audit` його б побачив лише постфактум. Можна додати як правило в `.claude/rules` або як ознаку в `self-improve`.

### Добре мати

**3.3. ADR як частина процесу** ([architecture-decision-records](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/architecture-decision-records/SKILL.md))
- Що це: неявні тригери ("ми вибрали X замість Y", зміна схеми, нова залежність) запускають запис рішення у стислому форматі (Y-statement для малих, MADR для середніх, RFC для великих) з життєвим циклом (proposed, accepted, superseded).
- Покриття: немає. Рішення зараз живуть у спеках і в `session-audit` decisions log (це інший плагін, не харнес).
- Вердикт: корисно, але харнес уже має спеки; найпростіше додати крок "запиши рішення" у `feature` і `libraries`, а не окремий скіл.

**3.4. Ворота впевненості і готовності до продакшну** ([plan-mode-review](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/plan-mode-review/SKILL.md))
- Що це: перед виконанням плану агент оцінює себе за 4 вимірами (розуміння вимог, знання коду, ризики, обсяг), поріг 80, для незворотних змін (міграції, видалення) 95. Окремо перевіряє радіус ураження, rollback, міграцію даних.
- Покриття: часткове. superpowers `writing-plans` і `feature` мають план, але без порогу і без питання "як відкотити".
- Вердикт: поле rollback і поріг для незворотних змін легко додати у `feature`; повну схему не треба.

**3.5. Доповнення до SDD: handoff-теги і ліміт ітерацій** ([subagent-driven-development](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/subagent-driven-development/SKILL.md), [reference/handoff-tags.md](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/subagent-driven-development/reference/handoff-tags.md))
- Що це: субагенти повертають результат у HTML-коментарі з фіксованими тегами (статус, файли, ризики), оркестратор читає їх машинно. Цикл "рев'ю, правка" обмежений трьома колами, потім ескалація користувачу. Режим "лише дослідження": субагент нічого не змінює.
- Покриття: часткове (чуже: superpowers SDD без цих доповнень).
- Вердикт: ліміт у 3 кола вартий переносу; теги потрібні лише якщо харнес сам парсить відповіді субагентів, а цього зараз немає.

**3.6. silent-failure-hunter** ([SKILL.md](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/silent-failure-hunter/SKILL.md))
- Що це: окремий прохід, що шукає тільки приховані збої: `catch` без логування, `|| default`, що маскує помилку, ігноровані Promise.
- Покриття: часткове. Лінтери ловлять порожній `catch`, але не семантичне "проковтнули і пішли далі".
- Вердикт: гарна ідея для кроку рев'ю у `feature`; один абзац у наявному чеклісті, не окремий скіл.

**3.7. Набір ai-* як необов'язковий модуль** ([ai-playbook](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ai-playbook/SKILL.md), [ai-decision-record](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ai-decision-record/SKILL.md), [ai-launch-check](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ai-launch-check/SKILL.md), [ai-incident-response](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ai-incident-response/SKILL.md), [ai-audit](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/ai-audit/SKILL.md))
- Що це: п'ять скілів для проєктів, де в продукті є LLM: запис рішення, чекліст запуску, реакція на інцидент, аудит.
- Покриття: немає.
- Вердикт: якщо харнес колись додасть модуль для проєктів з LLM-функціями, тут готова структура. Без такого модуля додавати зарано.

**3.8. claude-actions-auditor** ([SKILL.md](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/claude-actions-auditor/SKILL.md))
- Що це: аудит workflow з `anthropics/claude-code-action`: промпт-ін'єкція через PR і issue, надмірні права токена, небезпечні тригери (`pull_request_target`), "відмовки", які не слід приймати.
- Покриття: часткове (власне: zizmor ловить загальні помилки Actions, але не специфіку цього action).
- Вердикт: потрібно тільки проєктам, що його використовують; можна додати як умовний крок `security-audit`.

**3.9. Матриця зв'язків скілів (INTEGRATION.md)** ([файл](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/INTEGRATION.md))
- Що це: таблиця "який скіл після якого" і стандартні послідовності.
- Покриття: часткове. Цю роль виконує сам скіл `feature`, але для інших скілів зв'язків немає.
- Вердикт: низький пріоритет; доки скілів мало, `feature` достатньо.

**3.10. vibe-code-auditor** ([SKILL.md](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/vibe-code-auditor/SKILL.md))
- Що це: чекліст на вигадані імпорти, неіснуючі методи, надмірні абстракції в коді від ШІ.
- Покриття: часткове (типізація, лінтери, context7).
- Вердикт: більшість ловлять компілятор і лінтери; низький пріоритет.

**3.11. Життєвий цикл dev-сервера для браузерних тестів** ([browser-testing/scripts/with_server.py](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/skills/browser-testing/scripts/with_server.py))
- Що це: скрипт піднімає сервер, чекає готовності порту, запускає перевірку, гасить сервер.
- Покриття: часткове (чуже: `playwright-cli`; власне: крок браузерної перевірки). Якщо `playwright.config` уже має `webServer`, скрипт зайвий.
- Вердикт: добре мати лише для проєктів без `webServer` у конфігу.

### Не варто

- 5-рольове дизайн-рев'ю й дебати (multi-agent-brainstorming): багато токенів, мало користі понад superpowers brainstorming.
- Перевірка деплою через `gh run list` після злиття (deployment-ci-cd, iterate-pr): харнес працює на `main` без PR.
- iterate-pr, pr-review: орієнтовані на PR-процес, якого немає в робочому процесі автора.
- Загальні "рамки мислення" (decision-frameworks, mental-model-applier, second-order-thinker, the-fool, titan-methodology, domain-finder): тексти без прив'язки до коду.
- clean-code, code-explainer, changelog-generator: правила чистого коду покривають лінтери, changelog робить `scripts/release.mjs`.

## 4. Де харнес гірший

Чесно, там, де зовнішній репозиторій дає більше:

1. Немає аудиту конфігурації самого `.claude/` (пункт 3.1). Це найсерйозніша прогалина.
2. Немає механічного виявлення зациклення (3.2).
3. Немає журналу архітектурних рішень як процесу (3.3).
4. Немає воріт впевненості й готовності до продакшну у плануванні (3.4).
5. Немає карти зв'язків між скілами (3.9). Поки скілів мало, це не проблема.
6. Немає управління AI-функціями проєкту (3.7), але це інша ніша.
7. Ширина: у зовнішнього репозиторію 159 скілів проти ~8 власних плюс стороннє. Це різні цілі, не недолік.

## 5. Де харнес кращий

1. Це встановлюваний плагін із версіями, оновленням і злиттям із локальними змінами (`setup`, `update`). Зовнішній репозиторій треба копіювати вручну.
2. Справжні хуки і Stop-гейт (`guard.sh`, `check-all.sh`, secretlint, `format-lint-file.sh`) замість правил, які агент може проігнорувати. Скіли зовнішнього репозиторію є лише текстом.
3. Аудит безпеки сторонніх скілів у `security-audit`. Зовнішній репозиторій сам копіює чужі скіли без перевірки.
4. Жодних висячих посилань: скіли харнесу самодостатні. Зовнішні посилаються на `leverage-patterns.md`, `core-behaviors.md`, `code-standards.md`, `docs/plans/TEMPLATE.md` і 42 іменовані агенти, які існують лише там.
5. Скіли загальні для стеків (React, Next.js, Node, Electron, Python), а не прив'язані до Java, NestJS, Flutter, Angular.
6. Не дублює чуже: ставить superpowers, claude-security, context7, vercel-labs, wshobson як є, а зовнішній репозиторій тримає свої копії, які застаріють.
7. Вимірювані перевірки (розміри і відступи елементів, `context-size.sh`, `tasks/skills-audit.mjs`, `skill-usage.mjs`) замість порад. Зовнішні UI-скіли (ui-visual-validator, design-system) є чеклістами.
8. Релізи й changelog автоматизовані (`scripts/release.mjs`, commitlint).

## 6. Стек-специфічне (коротко)

- **Java/Spring** (окремо, як просили): `java-spring-api`, `java-coding-standard`. Два скіли, написані в тому ж чеклісному стилі; тут нічого переносити в харнес, бо він не має Java-модуля. Гляньте `claude-spring-boot.md` поруч для глибшого розбору.
- **NestJS:** `nestjs-api`, `nestjs-coding-standard`.
- **Angular:** `angular`, `angular-best-practices`, `angular-spa`, `angular-ui-patterns`, `a2ui-angular`, `screenshot-to-angular`, `tailwind-patterns`.
- **Flutter/Dart/мобільне:** `flutter-mobile`, `flutter-animations`, `flutter-genui`, `flutter-security-expert`, `riverpod-patterns`, `screenshot-to-flutter`, `three-dart-*` (5), `mobile-design`, `mobile-developer`.
- **Python:** `python-dev`, `python-packaging`, `python-patterns`, `python-testing-patterns`, `uv-package-manager`, `pydantic-models-py`. Покриває модуль `python-practices` (wshobson: `python-testing-patterns`, `python-code-style` та інші), тож частково дублікати.
- **TypeScript:** `typescript-advanced-types`, `typescript-expert`, `typescript-pro`. Частково перекривають `node-practices` (`modern-javascript-patterns`).
- **Google ADK/Firebase/GCP:** `google-adk`, `adk-deploy-guide`, `adk-dev-guide`, `adk-eval-guide`, `adk-observability-guide`, `gemini-api-dev`, `firebase-basics`, `firebase-hosting-basics`, `gcp-cloud-run`, `gcp-finops`.
- **Магазини і платежі:** `asc-*` (7: cli-usage, crash-triage, id-resolver, release-flow, signing-setup, submission-health, testflight-orchestration), `gpd-*` (6), `app-store-optimization`, `revenuecat`, `stripe`.
- **Бази даних:** `postgres-best-practices` (Supabase), `postgresql`, `sql-pro`, `sql-optimization-patterns`, `nosql-expert`, `database-schema-designer`.
- **three.js:** `threejs-*` (10: animation, fundamentals, geometry, interaction, lighting, loaders, materials, postprocessing, shaders, textures).
- **LLM/RAG/агенти:** `agentic-ai-dev`, `agentic-ai-coding-standard`, `ai-chat`, `rag-architect`, `rag-debugger`, `rag-evaluator`, `rag-review`, `rag-security-reviewer`, `vector-database`, `weaviate`, `weaviate-cookbooks`, `voice-ai-development`, `voice-ai-engine-development`, `streaming-protocols`, `eval-guide`, `llm-evaluation`, `prompt-engineering-patterns`, `mcp-builder`, `mcp-tool-validator`.
- **Інфраструктура:** `terraform-skill`, `terraform-module-library`, `docker`, `deployment-ci-cd`, `workflow-orchestration-patterns` (Temporal), `ddd-architect`.

Для харнесу ця група не потрібна: він навмисно не додає стек-специфічних скілів сам, а ставить перевірені сторонні (vercel-labs, wshobson).

## 7. Висновок (за пріоритетом)

1. **Додати крок аудиту `.claude/` у `security-audit`** (3.1): `settings.json` allow/deny, хуки, MCP. Єдина прогалина рівня "важливо" з реальним ризиком безпеки.
2. **Додати правило про зациклення** (3.2): чотири ознаки відсутності прогресу, після них зупинка і зміна підходу.
3. **Додати в `feature` поле rollback і поріг впевненості для незворотних змін** (3.4), а також ліміт у 3 кола рев'ю (3.5). Дешево, без нових скілів.
4. **Додати абзац про приховані збої в крок рев'ю** (3.6) і, можливо, крок "запиши рішення" (3.3).
5. Решту (ai-* модуль, claude-actions-auditor, with_server, INTEGRATION-матриця, vibe-code-auditor) відкласти до появи потреби в конкретному проєкті.
6. Не брати: все стек-специфічне, "рамки мислення", PR-цикли, копії superpowers, vercel-labs і Anthropic, що харнес уже ставить.

Загальна оцінка: репозиторій цінний як склад ідей, а не як шаблон для копіювання. Приблизно 20 із 159 скілів загальні й змістовні, і з них лише 2-3 дають нове харнесу. Решта або копії того, що харнес уже ставить, або прив'язані до чужих стеків.

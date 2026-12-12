# claude-code-onboarding: агенти (`.claude/agents/`)

Джерело: https://github.com/kumaran-is/claude-code-onboarding, папка `.claude/agents/`. Префікс посилань нижче: `https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/<name>.md`.

## 1. Огляд scope

- 75 файлів агентів + папка `references/` (5 підпапок: idea-to-backlog, mvp-shortlist, premium-wireframe, presentation, reddit-research) + `coordination-config.yaml` (948 рядків, прочитано повністю).
- Прочитано повністю: усі загальні агенти (plan-challenger, reality-checker, silent-failure-hunter, code-reviewer, security-reviewer, architect, tdd-guide, error-detective, code-simplifier, comment-analyzer, pr-test-analyzer, type-design-analyzer, output-evaluator, performance-oracle, dx-optimizer, doc-updater, dedup-code-agent, skill-reviewer, rules-distill, browser-testing, frontend-design, design-system-reviewer, ui-standards-expert, accessibility-auditor, database-designer, ai-eval-designer, ai-security-reviewer, eval-reviewer, threat-modeling-expert, idea-to-backlog).
- Лише початок (30-70 рядків, достатньо щоб класифікувати): стек-специфічні й довгі продуктові агенти (wireframe-*, presentation, reddit-research, mvp-shortlist, *-reviewer під стек, Java, Flutter, NestJS, RAG, Terraform, deployment-engineer, mermaid-expert, tutorial-engineer). `references/*` і хвости довгих агентів не читав. README.md і CLAUDE.md репозиторію ті, що стосуються агентів, перевірив лише граф-пошуком згадок, не читав повністю.
- Якість у 5 рядків: (1) ідеї сильні, але лише 6-8 агентів дають нове (plan-challenger, reality-checker, silent-failure-hunter, performance-oracle, ai-security-reviewer, ai-eval-designer, rules-distill, mvp-shortlist); решта 60+ це тонкі обгортки над скілом у `../skills/`. (2) ~13 агентів мають `allowed-tools` замість `tools`: поле для агентів не діє, вони успадковують усі інструменти (tdd-guide, error-detective, dx-optimizer, doc-updater, rules-distill, python-reviewer, java-build-resolver, mermaid-expert, tutorial-engineer, eval-reviewer, adk-reviewer, python-worker-reviewer); частина без `model` (eval-reviewer, rag-*). (3) Майже скрізь `skills:` у frontmatter порожнє: чек-лист підтягується текстовим посиланням на `../skills/<skill>/reference/*.md`, крихко. (4) `coordination-config.yaml` описує 43 агенти, у репо 75, моделі розходяться (terraform-specialist: sonnet у yaml, opus у файлі; deployment-engineer: sonnet vs haiku), вердикти output-evaluator різні; і це лише документ, середовище виконання його не застосовує. (5) Приблизно 40 агентів прив'язані до стеку (Angular, Flutter, NestJS, Python/ADK, Spring, RAG) і для користувача (без стек-агентів) нецікаві.

Як їх викликають (grep по `.claude/commands` і `.claude/skills`): тільки ~45 з 75 згадані в командах. Згадки в командах: code-reviewer (review-code, review-pr), security-reviewer (6 команд), silent-failure-hunter, type-design-analyzer, comment-analyzer, pr-test-analyzer, code-simplifier (усі лише через review-pr), tdd-guide (tdd, test-coverage), output-evaluator (validate-changes). **Без жодної згадки в командах** (викликаються лише за description або з yaml): reality-checker, performance-oracle, error-detective, dx-optimizer, database-designer, browser-testing, skill-reviewer, dedup-code-agent, ai-security-reviewer, ai-eval-designer, eval-reviewer, rag-eval-runner, rag-implementation-reviewer, plan-challenger (README згадує 5 разів, команди ні), terraform-specialist, deployment-engineer, design-system-reviewer, ui-standards-expert, python-reviewer, java-build-resolver. Тобто найцікавіші загальні агенти в самому репо фактично «мертві» без ручного виклику.

Покриття: карту «Покриття харнесу.md» перевірено наприкінці лише точково (performance, threat-model, security); решту покриття визначено самостійно. Використано сусідній звіт [Загальні агенти.md](Загальні%20агенти.md), `modules.json` харнесу (superpowers, claude-security, web-design-guidelines, frontend-design) і правила `modules/shared/core/js/.claude/rules/harness/javascript.md`, `feature-workflow`, `plan-execution`. Харнес сам не постачає жодного агента (немає `agents/`).

## 2. Повний інвентар

Позначки покриття: «немає / частково / повністю» + чим. Вердикти: критично / важливо / добре мати / не варто. Колонка «Frontmatter»: модель, інструменти (T = `tools`, A = лише `allowed-tools`, тобто не діє), permissionMode.

### 2.1 Рев'ю коду і якості (загальні)

| Агент | Frontmatter | Що робить і як | Якість | Покриття в харнесі | Вердикт |
|---|---|---|---|---|---|
| [code-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/code-reviewer.md) | sonnet, T Read/Grep/Glob/Bash, default, memory project | Обгортка над скілом `code-reviewer`; «Only report an issue if you are ≥ 80% confident... Do not hedge»; вердикт `APPROVE/NEEDS_REVIEW/BLOCK` з лічильниками CRITICAL/HIGH/MEDIUM/LOW | Коротка, корисна лише межа 80% | повністю: вбудований `/code-review`, `simplify`, superpowers `task-reviewer-prompt` (там же «Do Not Trust the Report»), офіційний feature-dev | не варто |
| [silent-failure-hunter](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/silent-failure-hunter.md) | sonnet, T Read/Grep/Glob/Bash | «An empty catch block is not error handling — it's a lie to the operator». 5 правил (fallback явний; catch вузький; mock лише в тестах; помилка має дійти до оператора), заборонні шаблони `catch (e) { return []; }`, `{ return MockData.x; }`, `{ log.error(e); }`; серйозність CRITICAL/HIGH/MEDIUM | Хороший, конкретний. Копія офіційного pr-review-toolkit | частково: правило `javascript.md` («Never swallow an error», `.catch(() => {})`), лінтери (Ruff `BLE001`); офіційний pr-review-toolkit не ставиться | добре мати: правило вже є, агент-перевірка лише додає прохід по diff. Дешевше порадити плагін |
| [code-simplifier](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/code-simplifier.md) | sonnet, Read/Grep/Glob | Пропонує спрощення без зміни поведінки | Звичайний | повністю: вбудований `simplify` | не варто |
| [comment-analyzer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/comment-analyzer.md) | sonnet, Read/Grep/Glob | Перевіряє, що коментарі не застаріли й не брешуть | Копія pr-review-toolkit | немає, але правила харнесу про коментарі (стисло) частково | добре мати (низький пріоритет) |
| [pr-test-analyzer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/pr-test-analyzer.md) | sonnet, Read/Grep/Glob/Bash | Оцінює повноту тестів PR | Копія pr-review-toolkit | частково: `reports` (coverage) в `audit`, TDD у `feature` | не варто |
| [type-design-analyzer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/type-design-analyzer.md) | sonnet, Read/Grep/Glob | Перевіряє інваріанти і інкапсуляцію типів | Копія pr-review-toolkit, корисний лише для TS/типізованого коду | частково: строгі типи в `javascript.md`/basedpyright | не варто |
| [performance-oracle](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/performance-oracle.md) | sonnet, Read/Grep/Glob/Bash | Рев'ю продуктивності. «If you cannot satisfy all three [file:line, measured/estimated impact with confidence, concrete fix], drop the finding.» Шукає N+1, зайві рендери, алгоритмічну складність, бандл | Сильне правило «кожна знахідка з числом» | частково: Vercel `react-best-practices` (третє-сторонній скіл) для React/Next; для Node/Python немає | добре мати: саме правило «знахідка без числа відкидається» варто взяти у промпт перегляду, окремий агент не потрібен |
| [dedup-code-agent](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/dedup-code-agent.md) | haiku, Read/Glob/Grep/Bash | Шукає дублікати коду | Дрібний | частково: перевірка розміру файлів і `structure.md` | не варто |
| [output-evaluator](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/output-evaluator.md) | haiku, Read/Grep/Glob | Перевіряє результат іншого агента за критеріями (PASS/NEEDS_REVISION/FAIL, у yaml інші назви) | Розбіжність вердиктів з yaml | частково: `task-reviewer` superpowers і крок `feature` | не варто |

### 2.2 Планування, архітектура, виправлення

| Агент | Frontmatter | Що робить і як | Якість | Покриття | Вердикт |
|---|---|---|---|---|---|
| [plan-challenger](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/plan-challenger.md) | opus, Read/Grep/Glob | «**Iron Law:** Never modify code or files. Challenge every plan across all 5 dimensions; apply refutation reasoning before reporting — only challenges that survive refutation reach the report.» 5 вимірів: Assumptions, Missing Cases, Security Risks, Architectural Concerns, Complexity Creep, у кожного «kill question». Спростування: кожен виклик Stands / Weakened / Refuted. Вихід: «Refuted Challenges (transparency)», «What's Solid», «Needs Human Decision» | **Найкращий агент репо.** Єдина слабкість: в yaml розбіжні виміри, команди його не викликають | **немає**: `feature` просить апрув користувача, `writing-plans` лише самоперевірка автора, `builder-check` ставить питання, а не атакує | **важливо** (вже запропоновано у [Загальні агенти.md](Загальні%20агенти.md)) |
| [architect](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/architect.md) | sonnet, Bash/Read/Write/Edit/..., acceptEdits | Проєктує структуру, ADR | Тонка обгортка, але з правом запису | повністю: superpowers `brainstorming`, `writing-plans`, вбудований `Plan` | не варто |
| [error-detective](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/error-detective.md) | sonnet, A Read/Grep/Glob/Bash (T не діє) | Аналіз логів/стек-трейсів у проді, «NOT for code review» | Доречна межа ролі, але `allowed-tools` не працює | повністю: superpowers `systematic-debugging` (у головному контексті, що й потрібно: історія спроб) | не варто |
| [dx-optimizer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/dx-optimizer.md) | sonnet, A Bash/Read/Write/Edit/... | Покращує інструменти розробника (скрипти, README, CI) | Загальний «порадник» | частково: сам харнес (git hooks, pre-commit, CI) і `self-improve` | не варто |
| [tdd-guide](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/tdd-guide.md) | sonnet, A Bash/Read/Edit/Write (T не діє) | «Write the failing test FIRST». Якщо тест одразу зелений: «RED phase failed». Стабільність pass@1 і pass@3 | Цінне лише правило «зелений одразу = RED не пройдено» | повністю: superpowers `test-driven-development`, модулі `vitest/pytest/playwright` | не варто (але перевірити, що наш TDD-скіл вимагає побачити падіння) |
| [java-build-resolver](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/java-build-resolver.md) | sonnet, A Bash/Read/Edit | «Fix only what is broken. Never refactor, rename, or "improve" code adjacent to the error. One error → one fix → verify.» | Хороше правило мінімального фіксу, але під Maven/Gradle | немає (Java не в харнесі); загальна версія правила збігається з розділом «Surgical changes» CLAUDE.md користувача | не варто (Java: див. розділ 6) |

### 2.3 Перевірка результату, UI і дизайн

| Агент | Frontmatter | Що робить | Якість | Покриття | Вердикт |
|---|---|---|---|---|---|
| [reality-checker](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/reality-checker.md) | sonnet, Bash/Read/Glob/Grep, без permissionMode | «**Never issue APPROVED without visual evidence (screenshot) AND passing test output in the same response.**» Двійковий вердикт APPROVED/NEEDS WORK, за замовчуванням NEEDS WORK; щасливий шлях недостатній, «unhappy paths» обов'язкові; помилка в консолі браузера = NEEDS WORK. Працює через `playwright-cli` (у yaml вказано Chrome DevTools MCP, розбіжність) | Правило доказу сильне. «Default NEEDS WORK» штучно створює знахідки | частково: крок «Browser check» скіла `feature`, `- expect:` у плані, e2e (`playwright`), `playwright-cli` скіл. Різниця лише в незалежності перевіряючого | добре мати: брати правило «без доказу немає APPROVED», не окремий агент |
| [browser-testing](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/browser-testing.md) | sonnet, Bash/mcp:browser-use/Read/Grep, default | Тестує через MCP browser-use; «never use `browser_get_state({ include_screenshot: true })`» (126K+ токенів) | Практична порада про вартість токенів, але під конкретний MCP | частково: `playwright-cli`/`agent-browser` скіли у харнесі | не варто |
| [frontend-design](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/frontend-design.md) | sonnet, acceptEdits | Обгортка над скілом | Порожня | повністю: скіл `frontend-design` (Anthropic) і `web-design-guidelines` (Vercel) у `modules.json` | не варто |
| [ui-standards-expert](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/ui-standards-expert.md) | sonnet, Read/Write/Edit/Glob/Grep | Токени, тема, WCAG AA, «No hardcoded colors, no raw spacing» | Корисний чек-лист, прив'язаний до їхнього design-system скіла | частково: Vercel `web-design-guidelines`, shadcn, правила спейсингу харнесу | не варто |
| [design-system-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/design-system-reviewer.md) | sonnet, Read/Grep/Glob/Bash | Рев'ю змін спільних компонентів | Вузький | частково: те саме | не варто |
| [accessibility-auditor](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/accessibility-auditor.md) | sonnet, Read/Glob/Grep | WCAG-аудит | Дублює скіли | повністю: Vercel `web-design-guidelines` | не варто |

### 2.4 Безпека

| Агент | Frontmatter | Що робить | Якість | Покриття | Вердикт |
|---|---|---|---|---|---|
| [security-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/security-reviewer.md) | opus, Read/Bash/Grep/Glob | OWASP, секрети, SSRF, чек-лист у скілі. У yaml він перший у `conflict_resolution_priority` (13 рангів) | Нічого нового | повністю: `security-review` (вбудований), `claude-security`, скіл `security-audit` | не варто |
| [threat-modeling-expert](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/threat-modeling-expert.md) | sonnet, Read/Glob/Grep/Bash | STRIDE-моделювання загроз перед реалізацією | Хороша ідея «безпека до коду» | частково: третє-сторонній скіл `threat-model` з `claude-security`; `feature` його не викликає, є лише security review в кінці | не варто як агент; добре мати як один рядок у кроці «Plan» `feature` |
| [ai-security-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/ai-security-reviewer.md) | opus, Read/Grep/Glob/Bash | Безпека LLM-фіч. Аксіома: «Everything the model reads is untrusted input. Everything the model writes is an untrusted proposal until validated.» «'We added a prompt instruction telling the model not to do X' is not a security control.» Перевіряє prompt injection, виклики інструментів, витік даних | Дуже якісно, коротка щільна аксіома | немає (`claude-security` не про LLM-фічі, правила харнесу про LLM відсутні) | добре мати: корисно лише якщо користувач будує LLM-фічі. Аксіому варто винести в правило |
| [flutter-security-expert](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/flutter-security-expert.md) | sonnet | Безпека Flutter | Стек | n/a | не варто |

### 2.5 AI-фічі та оцінки

| Агент | Frontmatter | Що робить | Якість | Покриття | Вердикт |
|---|---|---|---|---|---|
| [ai-eval-designer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/ai-eval-designer.md) | opus, Read/Grep/Glob/Write | Проєктує eval-набір. «Floor is 100 eval cases for any feature above Tier 1». Розподіл: happy 60-70%, edge 15-20%, adversarial 10-15%, negative 5-10% | Конкретно, але числа догматичні | немає | не варто (поза профілем користувача, веб-стеки) |
| [eval-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/eval-reviewer.md), [rag-eval-runner](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/rag-eval-runner.md), [rag-implementation-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/rag-implementation-reviewer.md), [rag-pipeline-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/rag-pipeline-reviewer.md) | різні, без model | Рев'ю/запуск eval і RAG | Стек-специфічне AI | немає | не варто |

### 2.6 Документація, мета-інструменти, продукт

| Агент | Frontmatter | Що робить | Якість | Покриття | Вердикт |
|---|---|---|---|---|---|
| [rules-distill](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/rules-distill.md) | sonnet, A Glob/Grep/Read/Write/Edit | Витягує правила з коду в `.claude/rules`. «A candidate without 2 file:line citations is speculation.» | Найцікавіша ідея мета-класу: правило з ≥2 цитатами | частково: `self-improve` (з сесії) і `audit` (код проти правил). Витягу правил із коду немає | добре мати: правило «≥2 цитати» додати в `self-improve` при пропозиції нового правила |
| [skill-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/skill-reviewer.md) | haiku, Read/Glob/Grep | Перевіряє якість скілів | Корисно авторам скілів | частково: `claude plugin validate`, `session-audit` | не варто |
| [doc-updater](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/doc-updater.md) | haiku, A Bash/Read/Write | Оновлює «codemaps» і документацію | Генерує описи, що швидко застарівають | немає | не варто (codemaps = ще один файл для підтримки) |
| [mvp-shortlist](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/mvp-shortlist.md) | sonnet, 469 рядків | «The Kill List MUST be at least as long as the MVP feature list»; «Default verdict: GUILTY» | Оригінальна ідея, але продуктове | немає | не варто (не про код) |
| [idea-to-backlog](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/idea-to-backlog.md) | sonnet, ~450 рядків | Ідея → бек-лог | Довге, продуктове | частково: `feature` (spec/plan) | не варто |
| [reddit-research](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/reddit-research.md), [presentation](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/presentation.md), [wireframe-agent](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/wireframe-agent.md), [wireframe-iterator](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/wireframe-iterator.md), [wireframe-reviewer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/wireframe-reviewer.md), [premium-wireframe-2026](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/premium-wireframe-2026.md), [publish-wireframes](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/publish-wireframes.md) | sonnet/haiku, 180-360 рядків | Продуктовий пайплайн: дослідження, вайрфрейми, слайди | Великі промпти, свої команди | немає | не варто |
| [mermaid-expert](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/mermaid-expert.md), [tutorial-engineer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/tutorial-engineer.md) | haiku/sonnet, A | Діаграми, туторіали | Загальні «персони» | немає | не варто |
| [deployment-engineer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/deployment-engineer.md), [terraform-specialist](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/terraform-specialist.md), [database-designer](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/database-designer.md) | haiku/opus/sonnet | Деплой, Terraform, схема БД | Персони, без уникальної механіки | частково: модуль `ci`, `release` | не варто |

### 2.7 Стек-специфічні (30+ агентів; детально не потрібні)

| Група | Агенти | Примітка |
|---|---|---|
| Python | python-dev, python-reviewer, python-worker-reviewer, postgresql-database-reviewer | обгортки над скілами |
| NestJS | nestjs-api, nestjs-reviewer | те саме |
| Angular | angular-spa, a2ui-angular | те саме |
| Flutter/Mobile | flutter-mobile, flutter-genui, flutter-security-expert, mobile-developer, riverpod-reviewer | те саме |
| Agentic AI / Google ADK | agentic-ai-dev, agentic-ai-reviewer, google-adk, adk-reviewer | те саме |
| RAG / вектори | pgvector-schema-reviewer, weaviate-schema-reviewer, rag-* | див. 2.5 |
| Java/Spring | java-spring-api, spring-reactive-reviewer, java-build-resolver | розділ 6 |

Спільна проблема цієї групи: «розробник на стек X» мало додає до моделі, а чек-лист живе у скілі, який агентові не передзавантажується (`skills:` порожнє, посилання `../skills/...` крихке).

### 2.8 Оркестрація: [coordination-config.yaml](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.claude/agents/coordination-config.yaml)

4 рівні (P1 імплементори, P2 спеціалісти, P3 рев'юери, P4 утиліти), `task_distribution` (шаблон і сигнали до primary/secondary), `cross_consultation`, `conflict_resolution_priority` (13 рангів, security-reviewer перший), `quality_gates` (pre_commit, pre_pr, pre_merge, post_implementation), матриця `capabilities` read_only vs write (write-агенти в worktree), 20 `dispatch_examples`. Це документ, не механізм: середовище виконання його не читає. Розходиться з файлами агентів (43 vs 75 агентів; моделі; вердикти).

## 3. Ідеї, яких немає в харнесі

Відсортовано за вердиктом. Про загальні агенти як окрему тему див. [Загальні агенти.md](Загальні%20агенти.md).

### Важливо

**3.1. Крок спростування (refutation) у plan-challenger.**
- Що: перед тим як показати знахідку, агент намагається її спростувати: чи план вже це покриває, чи є патерн у коді, чи сценарій можливий. Лише Stands/Weakened йдуть у звіт, спростовані окремим списком «для прозорості», плюс «What's Solid» і «Needs Human Decision».
- Чому цінно: зменшує шум, головна біда AI-рев'ю. Те саме робить офіційний `code-review` (окремі агенти валідують кожну знахідку), але для планів нічого нема.
- Покриття: немає. `feature` лише просить апрув.
- Як взяти: один агент `plan-challenger` в плагіні (`tools: Read, Grep, Glob`, `model: opus`) з викликом у кроці «Plan» `feature` лише для важкозворотних планів. Копіювати структуру: 5 вимірів + refutation + три вихідні секції; не копіювати 157 рядків з розбіжностями.

### Добре мати

**3.2. «Без доказу немає APPROVED».** reality-checker: вердикт лише з скриншотом І виводом тестів в одній відповіді; unhappy paths обов'язкові; помилка в консолі = NEEDS WORK. Покриття: частково (`feature` «Browser check», `- expect:`). Взяти одне речення в крок «Browser check» (докази в тій самій відповіді, консоль браузера чиста). Не брати «default NEEDS WORK».

**3.3. «Знахідка без числа відкидається» (performance-oracle).** Знахідка має мати file:line, оцінений вплив з рівнем впевненості, конкретний фікс; інакше відкинути. Покриття: частково (Vercel `react-best-practices` для React). Додати правило в `audit` для знахідок про швидкодію Node/Python. Окремий агент не потрібен.

**3.4. Аксіома безпеки LLM (ai-security-reviewer).** «Everything the model reads is untrusted input. Everything the model writes is an untrusted proposal until validated.» Покриття: немає. Корисно як правило `.claude/rules` для проєктів з LLM-викликами; не агент.

**3.5. Правило «≥2 цитати file:line» для нових правил (rules-distill).** Покриття: немає в `self-improve`. Одне речення в скіл: пропозиція нового правила без двох місць у коді/сесії, що це доводять, не показується.

**3.6. STRIDE перед реалізацією (threat-modeling-expert).** Покриття: частково, плагін `claude-security` (ставиться модулем `security`) має скіл `threat-model` (за «Покриття харнесу.md»), але `feature` його не викликає, безпека там лише наприкінці (`feature`, `security-audit`). Для зміни автентифікації/платежів додати короткий крок «загрози» у план.

**3.7. Silent-failure прохід по diff.** Правило вже в `javascript.md`, але нема перевірки, що воно дотримане в diff, лише лінтер на частину шаблонів. Дешево: порадити плагін pr-review-toolkit або додати пункт у фінальний огляд `feature`.

**3.8. Явний вердикт з лічильниками.** Формат `VERDICT: [APPROVE|NEEDS_REVIEW|BLOCK] — CRITICAL: N | HIGH: N | MEDIUM: N | LOW: N` робить результат рев'ю машинно-читабельним. Покриття: частково (`audit` має свої рівні). Низький пріоритет.

### Не варто

- **Матриця оркестрації (`coordination-config.yaml`)** як вид документа: 948 рядків не застосовуються середовищем, розходяться з файлами і витрачають контекст, якщо їх завантажувати. У харнесі логіка вшита у скіли і правила, що краще.
- **Імплементори, стек-персони, продуктові агенти (wireframe/presentation/reddit/mvp)**: проти побажань користувача і дублікати.
- **Агент на кожну роль**: опис кожного агента постійно лежить у контексті (попередження при сумі >15 000 токенів), 75 описів це суттєвий податок.

## 4. Де харнес гірший

- Немає незалежного перевіряльника плану (plan-challenger): користувач бачить лише план автора. Це єдина реальна прогалина з усього набору.
- Немає кроку «спростування» для знахідок будь-яких рев'ю, окрім вбудованого `/code-review`.
- Немає ранньої моделі загроз і правила про LLM-фічі.
- Правило «≥2 цитати» не застосовується при пропозиції правил.
- Немає механізму витягу правил із наявного коду (rules-distill), тільки з сесії (`self-improve`) і код проти правил (`audit`).

## 5. Де харнес кращий

- Харнес не постачає ні одного агента: нуль постійного податку за описи, тоді як у репо 75 описів завжди в контексті.
- Ніякого розсинхрону: у onboarding `coordination-config.yaml` розходиться з агентами (43 vs 75, моделі, вердикти), у ~13 агентів `allowed-tools` не діє (фактично повний доступ), частина без `model`. У харнесі модель субагента завжди називається в виклику (правило в `audit`/`plan-execution`).
- Правила харнесу доходять до субагентів автоматично (CLAUDE.md і `.claude/rules` підвантажуються), тоді як onboarding покладається на крихкі відносні посилання `../skills/...` і порожнє `skills:`.
- Перевірки реально виконуються (hooks, pre-commit, CI, `claude plugin validate`), а не описані в yaml.
- `plan-execution.md` ґрунтується на виміряних цифрах (база контексту рев'юера 85-100 тис. токенів), onboarding таких вимірів не має.
- Заборона паралельних імплементорів на одному дереві і `worktree.baseRef: head`: у onboarding write-агенти «в worktree» заявлені, але без урахування, що worktree бере default branch.

## 6. Стек-специфічне (коротко)

- Java/Spring: `java-spring-api`, `spring-reactive-reviewer` (opus), `java-build-resolver` («Fix only what is broken... One error → one fix → verify»). «Не зараз, можливо пізніше»: для майбутнього модуля Spring брати не агентів, а скіл/правила; ідею мінімального фіксу збірки можна перенести як правило.
- Решта (Python, NestJS, Angular, Flutter, ADK, RAG, pgvector, Weaviate, Terraform): користувач стек-агентів не хоче; Python покриває `python.md` + Ruff/basedpyright, Node/Next/React: Vercel-скіли.

## 7. Висновок (ранжований)

1. **plan-challenger** (refutation, 5 вимірів): важливо, єдиний реально відсутній елемент. Додати як один агент `tools: Read, Grep, Glob`, `model: opus`.
2. Правило доказу з reality-checker (скриншот + тести в одній відповіді, консоль чиста) у крок «Browser check» `feature`: добре мати.
3. «≥2 цитати» (rules-distill) у `self-improve`: добре мати.
4. «Знахідка без числа відкидається» (performance-oracle) у `audit` для Node/Python: добре мати.
5. Аксіома LLM-безпеки (ai-security-reviewer) як правило, якщо користувач почне робити LLM-фічі: добре мати.
6. STRIDE-крок для змін авторизації/платежів: добре мати.
7. Решта 65+ агентів, оркестраційний yaml і всі стек-/продуктові агенти: не брати. Головний урок репо: постійний податок описів і розсинхрон конфігурації; харнес правильно тримає знання в правилах і скілах, а не в агентах.

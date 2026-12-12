# claude-code-onboarding: процеси й документація

Репо: https://github.com/kumaran-is/claude-code-onboarding. Префікс зовнішніх шляхів: `https://github.com/kumaran-is/claude-code-onboarding/blob/main/`.
Порівняння з харнесом `plugins/codebase-harness/` (skills `feature`, `audit`, `self-improve`, `setup`, правила модуля `feature-workflow`). Агенти, команди, хуки й скіли репо описують сусідні нотатки.

## 1. Огляд scope

Що прочитано (чесно, не все повністю):

- `.aidlc-rule-details/` (AI-DLC, ~40 файлів): повністю `process-overview`, `session-continuity`, `content-validation`, `depth-levels`, `overconfidence-prevention`, `code-generation`, `operations`, `workspace-detection`, `requirements-analysis`. На 40-80%: `workflow-changes`, `error-handling`, `question-format-guide`, `terminology`, `reverse-engineering`, `user-stories`, `workflow-planning`, `units-generation`, `application-design`, `functional-design`, `nfr-*`, `infrastructure-design`, `build-and-test`, розширення security і PBT (усі заголовки правил, текст ~40%). Тільки початок: `welcome-message`, `ascii-diagram-standards`.
- `docs/workflows/` (86 файлів): ~30 процесних прочитано на 80-200 рядків (aidlc, ideation-to-spec, plan-review, SDD, parallel-agents, ralph, nexus, brainstorming, PR/review/bug/incident/debt, onboarding, team-memory, hookify, new-skill тощо). ~11 лише заголовки й gates (security-audit, security-hardening, threat-modeling, adr-creation, architecture-design, architect-review, product-ideation-pipeline, documentation-generation, deployment-ci-cd, mcp-server-setup, clean-code-review). ~45 стекових/інструментальних лише заголовки й Iron Law (feature-*, docker, api-*, e2e, visual-regression, a11y, design-system, llm-eval, db, terraform, GCP, stripe, mobile, release тощо).
- `README.md` (4300 рядків, 205 KB): оглянуто зміст і ключові розділи (вибір інструмента, blackbox, ralph, autoresearch, lessons, моделі/вартість, agent teams, CI), решта це інсталяція, голос, MiniMax, Desktop, MCP-прикладі, довідник; маркетинг пропущено.
- `docs/setup-audit-report.md`, `docs/plans/TEMPLATE.md`: повністю.
- Харнес: `skills/feature`, `self-improve`, `audit` (початок), rules `feature-workflow.md`, `plan-execution.md`, хуки, `IDEAS.md`, `CLAUDE.md`. Файл `Покриття харнесу.md` на момент завершення ще не існував, тому покриття перевірене самостійно: харнес ставить `superpowers@claude-plugins-official` (brainstorming, writing-plans, executing-plans, subagent-driven-development, test-driven-development тощо) через модуль `feature-workflow`, а також Context7, `security-review`. Тому все, що вже дають superpowers, позначено "third-party".

Якість у п'яти рядках:

1. Це зрілий, але надмірно важкий процесний шар: багато файлів переказують один і той самий скіл з Iron Law, а реальної механіки (хуки, скрипти) в `docs/workflows/` мало, це проза.
2. AI-DLC взято з awslabs/aidlc-workflows: сильна ідея (файли-питання, плани-чекбокси, audit trail), але повний цикл тягне десятки артефактів на задачу й роздуває контекст; автори самі виправляли "overconfidence" в правилах.
3. Найцінніше: `plan-review` + adversarial `plan-challenger`, `multi-agent-brainstorming` з Decision Log, шаблон плану з Context Brief/Rollback/Mutations Log, lessons з життєвим циклом, autoresearch (метрика + `git reset` при регресії), `setup-audit-report` як метод чистки правил.
4. Багато "нових" ідей це вже superpowers (TDD, SDD, brainstorming, writing-plans, verification-before-completion), які харнес ставить.
5. Є протиріччя в самому репо (звіт аудиту знаходить 41 зайве правило з ~187 і 5 конфліктів), тобто сам набір розрісся.

## 2. Повний інвентар

Позначення покриття: none / partial / full. "харнес" = власні файли плагіна, "3rd" = установлені сторонні скіли (superpowers, Vercel тощо).

### 2.1 Життєвий цикл AI-DLC (`.aidlc-rule-details/`)

| Елемент | Що це і як працює | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| [process-overview](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.aidlc-rule-details/common/process-overview.md), команда `/aidlc` | Фази INCEPTION (що/навіщо), CONSTRUCTION (як), OPERATIONS (порожня заглушка). Етапи ALWAYS і CONDITIONAL, правила підвантажуються ліниво | Продумано, але OPERATIONS порожня; важко для малих задач | partial: `feature` має spec, plan, tests, review, але без фаз і без умовних етапів (3rd: brainstorming, writing-plans) | не варто (повний цикл), ідеї окремо нижче |
| Етапи ALWAYS: Workspace Detection, Requirements Analysis, Workflow Planning, Code Generation, Build and Test | Визначити greenfield/brownfield, зібрати вимоги, спланувати, згенерувати, зібрати | Нормально | partial: `feature` (spec, plan, TDD); detection покриває `setup` | не варто |
| Етапи CONDITIONAL: Reverse Engineering, User Stories, Application Design, Units Generation, Functional Design, NFR Requirements, NFR Design, Infrastructure Design | Виконуються за потреби; пропуск бінарний | Багато артефактів | none (харнес не має таких артефактів) | не варто: забагато церемоній для одного розробника |
| [depth-levels](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.aidlc-rule-details/common/depth-levels.md) (adaptive depth) | Етап або виконується, або ні; якщо так, усі артефакти створюються, змінюється лише глибина (minimal/standard/comprehensive) | Корисна ідея "глибина за складністю" | partial: `feature` вирішує за запитом, чи потрібен brainstorming, чи одразу план (`feature/SKILL.md`, "Then decide what the request needs") | добре мати: харнес вже робить це простіше |
| Жорсткий gate на етап + фіксований формат "REVIEW REQUIRED / WHAT'S NEXT" | Кожен етап завершується повідомленням з Request Changes / Add skipped stage / Approve | Добре для передбачуваності | partial: харнес питає схвалення плану лише коли spec від brainstorming або дія незворотна | не варто: харнес свідомо мінімізує зупинки (`plan-execution.md` "No stops between plans") |
| `aidlc-docs/audit.md` (append-only, дослівний лог з ISO-часом) | Кожен запит і відповідь дописуються | Роздуває, "дослівний" лог дорогий | none (харнес: spec і plan у `docs/superpowers/`, git як історія) | не варто |
| `aidlc-state.md` | Стан етапів і конфіг розширень; перший файл при відновленні | Працює як чекпойнт | partial: ledger плану (`plan-execution.md`), чекбокси плану | добре мати (див. розд. 3, п. 6) |
| [overconfidence-prevention](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.aidlc-rule-details/common/overconfidence-prevention.md), [question-format-guide](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.aidlc-rule-details/common/question-format-guide.md) | Питання тільки у файлах, варіанти A/B/C/X "Other", теги `[Answer]:`; відповіді перевіряються на розмиті слова ("depends", "maybe"), створюються обов'язкові уточнення; "when in doubt, ask" | Ідея розмитих слів добра; файли замість чату гірші за `AskUserQuestion` | partial (харнес сильніший): `feature` "Intent unclear: ask with AskUserQuestion... recommended option first", `references/questions.md` | добре мати: лише перевірка відповіді на розмитість |
| Двочастинний Planning/Generation (User Stories, Units, Code Generation) | План-чекбокси = єдине джерело правди; генерація ставить `[x]` і трасує історії; спочатку схвалення плану | Сильна ідея, перетинається з superpowers | full (3rd): `superpowers:writing-plans` + `executing-plans` чекбокси | не варто (вже є) |
| Brownfield правила code-generation | Змінювати файли на місці, не створювати `_modified`, перевірити дублікати; `data-testid` за схемою `{component}-{element-role}` | Практично | partial: `audit` і правила модулів; `data-testid` власного правила немає | добре мати: правило `data-testid` для playwright (мале) |
| [session-continuity](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.aidlc-rule-details/common/session-continuity.md) | Читати state, підвантажити артефакти попереднього етапу, показати "welcome back" | Добре для довгих задач | partial: "one feature per session", ledger, spec і plan на диску (`feature/SKILL.md` "Finish") | добре мати |
| [workflow-changes](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.aidlc-rule-details/common/workflow-changes.md) | Протокол зміни посеред шляху: оцінка впливу, підтвердження, архів `.backup.{timestamp}`, скидання стану, лог | Тяжко, але аналог є в Mutations Log (нижче) | none | не варто (Mutations Log простіше) |
| [error-handling](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.aidlc-rule-details/common/error-handling.md) | Рівні серйозності, помилки по етапах, відновлення зіпсованого state | Багато очевидного | none | не варто |
| Stale reverse-engineering (порівняти час артефактів і коду) | Пересканувати, якщо артефакти старші за код | Цікаво | none | не варто: харнес не має артефактів-описів коду |
| [content-validation](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.aidlc-rule-details/common/content-validation.md), ASCII-діаграми, Mermaid fallback | Перевірка діаграм перед записом | Дрібниця; сам аудит репо назвав це "too vague" | none | не варто |
| Розширення opt-in: security baseline (15 правил SECURITY), property-based testing (10 правил) | Вмикаються питанням на етапі вимог; повні правила лише при згоді; security блокуючі | Security дублює OWASP-списки; мапінг OWASP 2025 має TODO "needs verification". PBT цікавий | partial: `security` модуль і `security-review` (харнес/3rd), `security-audit` skill; PBT none | PBT: добре мати (лише для Python/Node ядра); security: не варто |
| [build-and-test](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.aidlc-rule-details/construction/build-and-test.md) | Генерує інструкції build/unit/integration/perf/contract/security/e2e і summary "Ready for Operations" | Документація замість запуску | full (харнес сильніший): Stop-хук `check-all.sh`, `npm run verify`, CI | не варто |
| [operations](https://github.com/kumaran-is/claude-code-onboarding/blob/main/.aidlc-rule-details/operations/operations.md) | Порожня заглушка | Нічого | none | не варто |

### 2.2 Планування, специфікація, ревʼю плану

| Елемент | Що це і як працює | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| [ideation-to-spec](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/ideation-to-spec.md) | /brainstorm (опц.), feature-forge (EARS-критерії, `docs/specs/YYYY-MM-DD-*.md`), pre-mortem (the-fool, 5 режимів), plan-review, plan-challenger, коміт обох файлів; gate на кожній фазі | Сильний ланцюг, але 5 кроків перед кодом | partial: `feature` (brainstorming, spec, plan); pre-mortem і EARS none | pre-mortem: важливо (розд. 3, п. 1); EARS: не варто |
| [plan-review](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/plan-review.md) | Фаза 0 self-review, 5 фаз (архітектура, якість, тести, продуктивність, production readiness), тріаж RED/YELLOW/GREEN, збереження в `docs/plans/` як точка відновлення після compaction | Добре, але 5 фаз для кожного плану забагато | partial: фінальний review плану, `writing-plans` (3rd); окремого ревʼю плану до коду немає | важливо: полегшена версія (розд. 3, п. 1) |
| plan-challenger (adversarial) | Агент opus, read-only, 5 вимірів, з етапом спростування (відсіяти хибні знахідки); перед реалізацією | Сильна ідея; "refutation step" ключова | none до коду (харнес ревʼює після коду) | важливо (розд. 3, п. 1) |
| [docs/plans/TEMPLATE.md](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/plans/TEMPLATE.md) | Шаблон плану: Status, Context Brief (affected files, preconditions, invariants, verification command), Rollback Strategy, Acceptance Criteria, Dependency Graph, Mutations Log (split/insert/skip/reorder/abandon), Known Gaps, PR References | Найкраща річ у scope: кожне завдання самодостатнє для свіжого агента | partial: `plan-execution.md` вимагає "every requirement its reviewer will check" у dispatch, ledger; шаблону завдання з preconditions/invariants/verification/rollback немає | важливо: Context Brief + Mutations Log (розд. 3, п. 2, 3) |
| [multi-agent-brainstorming](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/multi-agent-brainstorming.md) | 5 ролей: Primary Designer ("Understanding Lock") - Skeptic - Constraint Guardian - User Advocate - Arbiter; Decision Log у `docs/decisions/`; APPROVED/REVISE/REJECT; ревʼюери лише критикують | Дорого (5 викликів) | partial: `superpowers:brainstorming` (3rd), одна сесія | не варто для щоденної роботи; "Understanding Lock" добре мати |
| [adr-creation](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/adr-creation.md), [architecture-design](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/architecture-design.md), [architect-review](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/architect-review.md) | MADR-шаблон, "API contracts before code", C4, ревʼю архітектури перед реалізацією | Стандартне | partial: spec у `docs/superpowers/specs/` фіксує рішення; ADR немає | добре мати: лише ADR як 1 короткий файл (розд. 3, п. 5) |
| [nfr-requirements](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/nfr-requirements.md) | Чек-ліст NFR, питання через AskUserQuestions, мапінг у acceptance criteria; gate "жодне поле не TBD" | Корисний чекліст | none | добре мати: короткий чекліст у `feature` для API/DB змін |
| [product-ideation-pipeline](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/product-ideation-pipeline.md), [documentation-generation](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/documentation-generation.md) | Продуктова ідея до специфікації; "read project templates first" | Заголовки | none / partial (spec) | не варто |
| [agent-activation-prompts](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/agent-activation-prompts.md) | Copy-paste шаблони диспатчу по етапах | Довідка | partial: `plan-execution.md` описує dispatch | не варто |

### 2.3 Виконання й оркестрація

| Елемент | Що це і як працює | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| [subagent-driven-development](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/subagent-driven-development.md) | Implementer - Spec Reviewer - Quality Reviewer (ревʼюери read-only); context packet передається явно, бо субагенти не успадковують CLAUDE.md/rules/lessons | Те саме, що superpowers SDD | full: харнес ставить `superpowers:subagent-driven-development` і має сильніший `plan-execution.md` (моделі, коли пропускати ревʼю, вартість ревʼю ~85-100k токенів) | не варто (харнес кращий) |
| [parallel-agents](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/parallel-agents.md) | 6 патернів оркестрації, шаблон диспатчу (задача, файли, фокус, формат, правила, confidence >=80%, file:line), синтез (дедуп, суперечності, severity, APPROVE/NEEDS_REVIEW/BLOCK, `output-evaluator` останнім) | Хороший шаблон синтезу | partial: `audit` паралелить субагентів по модулях і зливає знахідки ("merge across modules") | добре мати: словник вердиктів і поріг confidence у `audit` |
| [multi-agent-patterns](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/multi-agent-patterns.md) | Дерево рішень: один агент чи supervisor/swarm/hierarchical; перевірка бюджету "~15x токенів; чи дешевше апгрейд моделі" | Цінний принцип вартості | partial: `plan-execution.md` рахує ціну ревʼю, одна фіча на сесію | важливо як принцип, але харнес уже його застосовує |
| [nexus-orchestration](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/nexus-orchestration.md) | 6 фаз між сесіями (spec - архітектура/контракти - схема - реалізація SDD - security - deploy), state-файл `docs/nexus-state/<feature>.md`, resume: TaskList, план, state, git log, розбиття на PR-слайси | Для великих фіч; PR-слайси не пасують до роботи на `main` | partial: ledger плану, правило "fresh session per plan" | не варто |
| [ralph-loop-autonomous](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/ralph-loop-autonomous.md) | Stop-хук `stop-ralph-loop.sh` повторно подає промпт, поки не виконано двійкову completion promise; стан у `.claude/ralph-loop-state.md`; `/cancel-ralph` | Працює, але "сліпий": погані зміни накопичуються | none (власний Stop-хук харнеса робить check, але не цикл) | не варто: ризик накопичення; autoresearch кращий |
| autoresearch (README) | Вимірює метрику (кількість `as any`, `console.log`, warnings), агент виправляє 3-5 місць, перевимір, при регресії `git reset --hard`; зупинка за max-iterations або 0 | Єдина "об'єктивна" петля, ідея Karpathy | none; найближче `audit` (разова, без петлі) | добре мати (розд. 3, п. 7) |
| [session-checkpoints](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/session-checkpoints.md) | `/checkpoint` пише SHA і змінені файли у `.claude/checkpoints.log` | Дрібниця | full (git commits на `main` кожен таск) | не варто |
| [workflow-orchestration-patterns](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/workflow-orchestration-patterns.md) | Temporal: activities, workflow, worker | Не процес розробки, а технологія | none | не варто (стекове) |

### 2.4 Ревʼю, перевірка, PR, баги

| Елемент | Що це і як працює | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| [pre-commit-validation](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/pre-commit-validation.md) | `/pr-risk` (5 факторів 0-10, ділити PR при >20 файлах або >1000 рядків), `/validate-changes` (haiku "LLM-as-judge", дефолт NEEDS_REVIEW), аналіз покриття, `verification-before-completion`, аудит залежностей | Багато шарів поверх детермінованих перевірок | partial (харнес сильніший): Stop-хук `check-all.sh` (lint, types, tests, knip, dupes), `pre-commit`, `security`, `ci`; "verification-before-completion" 3rd (superpowers) | не варто; LLM-суддя слабший за детермінований gate |
| PR risk score і правило розбиття | Оцінка ризику й поріг розміру | Евристика | none (харнес працює на `main`, без PR) | не варто |
| [pr-shipping](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/pr-shipping.md), [iterate-pr](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/iterate-pr.md) | PR-ризик, `/review-pr` 6 агентів, security gate, `/ship`; цикл виправлення CI з класифікацією збоїв, мінімальний фікс, локальні тести перед пушем | Цикл CI-fix корисний | partial: `ci` модуль; PR-процеси свідомо відсутні (CLAUDE.md "no PRs") | не варто (PR-центричне); CI-fix цикл: добре мати |
| [code-review](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/code-review.md), [clean-code-review](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/clean-code-review.md) | Маршрутизація ревʼюера за стеком, security-ревʼюер завжди | Стекова маршрутизація | partial: фінальний review в `plan-execution.md`, `security-review` (built-in) | не варто (стекові агенти не потрібні) |
| [receiving-code-review](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/receiving-code-review.md) | Оцінити кожну пропозицію, категоризувати, професійно не погоджуватись, двоетапний протокол | Корисно | full (3rd): `superpowers:receiving-code-review` | не варто |
| [vibe-code-auditor](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/vibe-code-auditor.md) | 7 вимірів для AI-коду: вигадані імпорти й версії API, Production Readiness Score 0-100 з діапазонами дій | Вигадані імпорти ловить tsc/knip | partial: `audit` + types/knip/oxlint | не варто (вигадані імпорти ловить tsc, версії Context7) |
| [bug-fix](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/bug-fix.md) | Autonomy Ladder (ясно: діяти, помірно: дослідити, неясно: питати), 4-фазний debugging, спочатку тест, що падає | Autonomy Ladder корисна | partial: `superpowers:systematic-debugging` і TDD (3rd); `feature` питає за незрозумілого наміру | добре мати: drabyna автономії можна обійти (CLAUDE.md користувача вже має "питати, коли неясно") |
| [production-incident](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/production-incident.md) | P0-P3, цілі часу пом'якшення, спершу mitigation, потім діагностика, post-mortem | Для команд з on-call | none | не варто (інші користувачі) |
| [tech-debt-cleanup](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/tech-debt-cleanup.md) | "Без тестів не чистити", characterization-тести, матриця ризик/цінність | Розумно | partial: `audit` (звіт, вибір, фікс) | добре мати: "спершу характеризаційні тести" як рядок в `audit` перед структурними фіксами |
| [test-coverage-audit](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/test-coverage-audit.md) | Поріг 80%, 100% для auth/crypto/payments/migrations; 8 категорій edge-cases | Пороги за класом корисні | partial: `reports` команда з покриттям в `audit`; per-class порогів немає | добре мати (розд. 3, п. 8) |
| [test-driven-development](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/test-driven-development.md) | Red-Green-Refactor, піраміда 70/20/10 | Класика | full (3rd): `superpowers:test-driven-development`, `feature` крок "Unit tests first" | не варто |
| [build-error-resolution](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/build-error-resolution.md) | Цикл виправлення збірки | Мінімум | full: Stop-хук повертає помилки агенту | не варто |
| [security-audit](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/security-audit.md), [security-hardening](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/security-hardening.md), [threat-modeling](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/threat-modeling.md) | Конвеєр audit - SAST - залежності - xss; STRIDE і attack trees; assess - remediate - controls - validate | Стандартно | full (харнес сильніший): `security-audit` skill + `security-review` + Claude Security scan + `skills-audit.mjs` | не варто (threat modeling: добре мати лише для нової архітектури, рідко) |
| [hookify-management](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/hookify-management.md) | YAML-правила `.claude/hookify.*.local.md` (подія, tool, pattern, message) лише для доведених повторюваних помилок | Правильна дисципліна "лише після повторень" | partial (харнес сильніший): `self-improve` вносить правило в linter config, rules, або хук і доводить, що воно працює | не варто |

### 2.5 Памʼять, самонавчання, вартість, команда, онбординг

| Елемент | Що це і як працює | Якість | Покриття | Вердикт |
|---|---|---|---|---|
| Lessons log (`.claude/rules/lessons.md`, README) | При виправленні Claude пише 4-рядковий урок; макс. 15 записів; повтор 3 рази піднімає в правило і видаляє з lessons; одноразові випадають по ліміту | Хороший життєвий цикл, обмежує розростання | partial: `self-improve` ловить повторювані проблеми в кінці фічі і кладе в перевірки/правила, без журналу ("Do not write a log"), `session-audit` плагін показує виправлення | добре мати: харнес уже відфільтровує "лише що повториться"; журнал не потрібен |
| Blackbox (`blackbox/session-log.md` + політика + Stop-хук) | Append-only лог рішень і змінених файлів, ніколи не автозавантажується; хук дописує git-зміни | Спірно: сам аудит репо знайшов конфлікт "no unsolicited docs" vs обовʼязкові діаграми; журнал не читається | none | не варто (git log і specs виконують роль) |
| [setup-team-memory](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/setup-team-memory.md) | claude-mem + claude-mem-sync: export/merge/import через GitHub Actions за розкладом; сирі внески в gitignore, злите комітиться; щомісяця дистиляція патернів у правила | Складно, залежить від стороннього плагіна | none (користувач прямо відмовився від memory, CLAUDE.md розділ 9) | не варто |
| [developer-onboarding](https://github.com/kumaran-is/claude-code-onboarding/blob/main/docs/workflows/developer-onboarding.md) | 6 фаз: клон, інсталяція Claude Code, MCP, прочитати CLAUDE.md, система skill/agent/hook, стек, перша задача з TDD, `/review-code`, `/ship` | Для команди нових людей | partial: `setup` ставить усе в проєкт, README плагіна | не варто (харнес для одного, `setup` уже автоматизує) |
| README розд. 9 "Decision Matrix - When to Use What" | Таблиця: CLAUDE.md, settings, skill, command, subagent, hook, MCP, memory: що для чого | Корисна пам'ятка | full: `self-improve` "Fix" крок вирішує куди класти (linter, `.claude/rules`, CLAUDE.md) | не варто |
| README "Model Selection & Cost Awareness", MiniMax M2.5 | Таблиця моделей і цін, дешевша альтернатива | Застаріває; маркетинг | partial (харнес сильніший): `plan-execution.md` Models sonnet/opus/haiku з обґрунтуванням, хук `context-size.sh` (попередження >200K), "one feature per session" | не варто |
| Agent Teams (README) | Кілька сесій Claude з спільним списком задач і прямим обміном; екс. фіча | Експериментально, дорого | none (харнес забороняє паралельних implementer на одному дереві) | не варто |
| `setup-audit-report.md` (метод) | П'ять фільтрів для always-loaded правил: (1) дефолт Claude, (2) суперечить, (3) дубль, (4) латка під один збій, (5) занадто розмите; ранжування файлів за кількістю прапорців; оцінка економії токенів (~1750 з ~12-15K) | Найцінніший доказ: ~41 з ~187 правил зайві, 5 конфліктів | partial: `self-improve` ("never weaken", "extend existing before adding", CLAUDE.md <200 рядків), `skill-usage.mjs` для невикористаних скілів; чистки власних правил за фільтрами немає | важливо (розд. 3, п. 4) |
| Hooks "two-layer" (README), `Stop` blackbox | Хуки рівня проєкту й локальні | Описово | full (харнес сильніший: `hooks/` з `run.sh`, guard) | не варто |
| README "CI/CD & PR workflow" (Desktop стежить за PR, виправляє CI) | Автовиправлення CI | Бонусне | partial: `ci` модуль | добре мати |

### 2.6 Стекові та інструментальні workflows (близько 45)

Групи, лише за заголовками й Iron Law. Сильних ідей, яких не було б вище, немає: вони розкладають скіл по фазах "завантажити скіл, виміряти, виправити, gate".

| Група (файли) | Що це | Покриття | Вердикт |
|---|---|---|---|
| UI-якість: `accessibility-audit`, `design-system-compliance`, `visual-regression-testing`, `frontend-design`, `ui-ux-design`, `web-performance-optimization`, `fixing-motion-performance`, `tailwind-v4-patterns`, `typescript-type-system`, `screenshot-to-angular`, `screenshot-to-flutter` | axe+pa11y, lint дизайн-системи, 13-пунктний чекліст візуальної регресії, performance-бюджети | full (3rd): Vercel web-design-guidelines, `page-speed`, `playwright`, `tailwind` модулі | не варто |
| E2E й API: `browser-e2e-testing` (dual-MCP: DevTools для інспекції, Browser-Use для дій), `api-design`, `api-testing` | OpenAPI-спец, перевірка маршрутів | partial: `playwright`, browser-check правило | не варто |
| Дані й інфра: `database-schema-design`, `database-query-optimization`, `postgresql-connection-setup`, `pgvector-rag-pipeline`, `weaviate-*`, `embedding-model-migration`, `docker`, `terraform-module-development`, `cloud-run-terraform`, `gcp-cost-dr`, `deployment-ci-cd`, `file-uploads`, `stripe-payment-integration`, `revenuecat-subscription-integration` | Стекові покрокові інструкції; правило "down-міграція обовʼязкова" | none | не варто (поза стеком харнеса) |
| AI/LLM: `llm-evaluation`, `prompt-engineering-patterns`, `feature-agentic-ai`, `feature-google-adk`, `feature-a2ui-renderer`, `feature-flutter-genui`, `voice-ai-*`, `mcp-server-setup` | Метрики оцінки LLM, A/B-тест промптів | none | не варто |
| Мобільне й стекове: `feature-*` (angular, nestjs, python-fastapi, java-spring, flutter), `flutter-animations`, `mobile-developer`, `android-google-play-release`, `ios-app-store-release` | Фічі по стеках | none | не варто (стекові); Java: див. розд. 6 |
| Метафайли: `new-skill-creation`, `README` (індекс) | Скіл це "поведінковий контракт", тіло <=500 рядків, Iron Law, тригерні description, `reference/`; створювати лише з патернів, використаних 3+ рази | Правильна політика | partial: `self-improve`, `skill-usage.mjs`, плагін-авторинг; політики створення скілів немає | добре мати (розд. 3, п. 9) |

## 3. Ідеї, яких немає в харнесі

Відсіяно: усе, що вже дають superpowers (TDD, SDD, brainstorming, writing-plans, receiving-review, verification-before-completion, debugging), Vercel web-design-guidelines, `security-review`, Context7. Усі пункти нижче без стекових агентів.

### Важливо

1. **Перевірка плану до коду (adversarial plan review).** Зараз харнес ревʼює результат (фінальний review), але не сам план. Ідея: перед першим таском один read-only субагент за 5 вимірами (архітектура, тести, ризики незворотного, продуктивність, чого бракує) шукає дірки, а потім крок спростування відсіює хибні знахідки (без нього такий ревʼюер генерує шум). Пасує на крок "Plan" у `feature`, лише коли план торкається схеми/API/видалення даних (ті самі тригери, що вже є для схвалення плану). Pre-mortem ("припустимо, що фіча провалилась: чому?") як 3 питання в тому ж кроці. Джерело: `plan-review.md`, `ideation-to-spec.md`. Недолік: ще один виклик моделі; тому тільки за ризиковими тригерами.
2. **Самодостатнє завдання в плані (Context Brief).** Для кожного таска: Affected files, Preconditions, Invariants, Verification command, Acceptance Criteria; для ризикових (міграції, зовнішні сервіси) ще Rollback. Харнес уже вимагає, щоб імплементер отримав усі вимоги ревʼюера (`plan-execution.md`), але структури немає, тому їх легко забути. Реалізація: короткий шаблон-нагадування в `feature` або `plan-execution.md`, не окремий файл. Джерело: `docs/plans/TEMPLATE.md`.
3. **Mutations Log плану.** Після схвалення зміни плану (split, insert, skip, reorder, abandon) фіксуються з причиною, "не редагувати мовчки". Харнес має ledger, але він про виконання, не про зміну задуму. Одна таблиця в кінці плану. Джерело: той самий шаблон. Важливість середня; корисно для довгих планів, де після compaction втрачається, чому щось пропущено.
4. **Чистка власних always-loaded правил за п'ятьма фільтрами.** Метод із `setup-audit-report.md`: для кожного правила в `.claude/rules` і CLAUDE.md перевірити (дефолт Claude? суперечить іншому? дубль? латка під один збій? розмите?), порахувати токени. У репо так знайшли ~41 зайве з ~187 правил і 5 конфліктів. У харнесу є `skill-usage.mjs` (невикористані скіли) і ліміт CLAUDE.md <200 рядків, але перевірки правил на дублікати/конфлікти немає, а правил у харнеса багато (модулі stack-specific). Реалізація: крок в `self-improve` або режим `audit` "rules hygiene" (read-only звіт, питання, що прибрати). Не тягнути їхні висновки: їхні правила конкретно зайві, наші ні.

### Добре мати

5. **ADR як один короткий файл.** Рішення (що вибрали, чому, відкинуті варіанти) зараз лежать у spec, що важко знайти потім. Одно-сторінковий шаблон у `docs/decisions/`, лише коли brainstorming дійшов до справжнього вибору. Джерело: `adr-creation.md`, Decision Log у `multi-agent-brainstorming.md`.
6. **Файл стану довгої роботи.** Чекбокси плану є; "де зупинились і чому" після compaction відновлюється з ledger. Додавати окремий `aidlc-state.md`-аналог не варто, достатньо переконатись, що ledger містить поточний крок і рішення.
7. **Метрична петля autoresearch.** Для одного виміру (кількість `any`, `console.log`, warnings oxlint): виміряти, виправити невелику партію, перевимірити, при регресії скасувати. Об'єктивніше за `ralph` (той накопичує зміни наосліп). Пасує як режим `audit` для механічних чисток; харнес уже має `reports` команди з лічильниками, тобто база є. Ризик: `git reset --hard` на спільному `main` небезпечний при кількох агентах, тому відкат тільки своїх файлів (`git checkout -- <paths>`).
8. **Пороги покриття за класом коду.** 100% для auth/платежів/міграцій, нижчий загальний. Зараз `audit` лише показує покриття. Додати як підказку в правило тестів, не як gate.
9. **Політика створення скілів і правил.** Створювати скіл/правило лише для патерну, що повторився 3+ рази; тригерний description; тіло коротке. Харнес реалізує це неявно через `self-improve` ("лише що повториться"), можна записати одним реченням у `self-improve` для випадку "додати скіл".
10. **Розмиті слова в відповідях на питання.** Якщо відповідь користувача "залежить", "можливо", "мікс", ставити уточнення, а не вибирати мовчки. Одне речення в `references/questions.md`.
11. **Property-based тести (PBT).** Property-based тести для чистої логіки (парсери, серіалізація, обчислення). Для Python (hypothesis) і Node (fast-check) як опційний модуль. Лише коли в проєкті багато чистої логіки.
12. **`data-testid` за схемою `{component}-{element-role}`** для генерованого UI, щоб playwright-тести були стабільні. Рядок у правилі playwright.
13. **Словник вердиктів і поріг confidence** для субагентів у `audit` (знахідка лише з `file:line` і confidence >=80%). Зменшує шум; у `audit` вже є вимога правила, яке порушено.

### Не варто (чому)

Повний AI-DLC з 8 умовними етапами й дослівним audit.md; ralph-loop (накопичує помилки); blackbox і team memory (git і specs уже історія; користувач відмовився від memory); LLM-as-judge перед комітом (детермінований Stop-хук точніший і дешевший); PR risk score (немає PR); production-incident P0-P3 і onboarding-довідник (інша аудиторія); 5-рольове brainstorming (дорого).

## 4. Де харнес гірший

- Немає перевірки плану до написання коду; репо має два рівні (self-review і adversarial challenger).
- Немає структури завдання в плані (preconditions, invariants, verification, rollback) і журналу змін плану.
- Немає перевірки самих правил на дублікати, конфлікти й "дефолтну поведінку Claude" (аудит репо знайшов 41 зайве правило).
- Немає об'єктивної метрично-гейтованої петлі для механічних чисток (autoresearch).
- Немає ADR, тому рішення ховаються в specs.
- Немає per-class порогів покриття, NFR-чекліста для API/DB змін, перевірки відповідей на розмитість.

## 5. Де харнес кращий

- Детермінований gate: Stop-хук `check-all.sh` (lint, типи, тести, knip, dupes) замість LLM-судді й дев'яти процесних документів; помилки повертаються агенту автоматично.
- `plan-execution.md` з реальними числами: ревʼю коштує ~85-100k токенів на ревʼюера, коли пропускати ревʼю, які моделі, як не плутати чужі коміти на `main`. У репо такої економіки немає, лише загальний "~15x" принцип.
- Правила для кількох агентів на `main` (не чіпати чужі зміни, комітити лише свої шляхи) і для worktree; у репо вони застосовують гілки й PR.
- Мінімум зупинок (`No stops between plans`), одна фіча на сесію, хук `context-size.sh`: репо навпаки додає gate на кожен етап.
- `self-improve` доводить, що виправлення працює (фейкова подія в хук, лінт на поганому прикладі) і забороняє послаблювати перевірки; hookify-правила в репо цього не вимагають.
- Питання через `AskUserQuestion` з рекомендованим першим варіантом краще за файли з `[Answer]:`.
- `setup`/`update` автоматизують онбординг (одна команда), а в репо це 6 фаз вручну; `skills-audit.mjs` і `skill-usage.mjs` перевіряють сторонні скіли, чого в репо немає.
- Склад: харнес лишається малим, репо визнає розростання (187 правил, 92 скіли, 41 агент).

## 6. Стек-специфічне

- Java/Spring (`feature-java-spring.md`, `feature-nestjs`, `feature-python-fastapi`, `feature-angular-spa`, Flutter): стекові покрокові фічі. Java/Spring лише "maybe later": якщо додавати стек, взяти з нього лише перелік тем (контракт API, міграції з down-скриптом), а не роздутий процес.
- Усе з групи 2.6 (Temporal, Terraform, GCP, Stripe, RevenueCat, pgvector, Weaviate, голос, мобільні релізи) поза зоною харнеса, не рекомендується.

## 7. Висновок (за пріоритетом)

1. Перевірка плану до коду за ризиковими тригерами: adversarial-ревʼюер з кроком спростування і pre-mortem (розд. 3, п. 1).
2. Шаблон завдання з Context Brief і Rollback для ризикових змін (п. 2).
3. Mutations Log плану (п. 3).
4. Режим "rules hygiene" у `self-improve` або `audit`: п'ять фільтрів над власними правилами й CLAUDE.md (п. 4).
5. Метрична петля для механічних чисток як режим `audit`, із відкатом лише своїх файлів (п. 7).
6. ADR-файл на одну сторінку для справжніх вибірів (п. 5).
7. Дрібниці в існуючі файли: пороги покриття за класом, перевірка розмитих відповідей, `data-testid`, поріг confidence для знахідок, політика створення скілів (п. 8-10, 12, 13).
8. Решту (повний AI-DLC, ralph, blackbox, team memory, LLM-суддя, PR-risk, incident, стекові workflows) не брати.

Загальна оцінка: репо з процесного боку слабше за харнес у механіці й економіці, сильніше у двох місцях (перевірка плану до коду і гігієна правил). Решта або вже є в superpowers, або потребує PR-культури, якої в користувача немає.

# Нотатки: altmemy/claude-code-templates, `claude-ai-frontend`

Джерело: https://github.com/altmemy/claude-code-templates/tree/main/claude-ai-frontend (знімок `--depth 1`, один коміт «first commit», 2026-03-26). Усі файли теки прочитані повністю, плюс кореневі `README.md` і `README_AR.md` репо. Нічого не запускалось. Порівняно з `plugins/codebase-harness/` (стеки `react`, `nextjs`) і зі сторонніми skills, які харнес ставить (перевірено за реальним текстом у `~/.claude/skills/`).

Скорочення: `EXT` = `https://github.com/altmemy/claude-code-templates/blob/main/claude-ai-frontend`, `H` = `plugins/codebase-harness`.

## 1. Огляд scope

- **Що це.** Шаблон «клонуй і проси Claude згенерувати застосунок»: Next.js 16, React 19.2, TS 6, Tailwind 4.2, Biome, Vitest, Playwright, MSW, Zod 4, Zustand, TanStack Query. Не встановлювач: ні версій, ні оновлення, ні merge правок користувача. Одноразова копія.
- **Розмір.** 29 файлів у `.claude/` і корені, ~160 КБ: 7 агентів (~1500 рядків, ~58 КБ), 5 skills + 5 references (~100 КБ), 4 hooks, 5 rules по ~10 рядків, `settings.json`, `CLAUDE.md` (~70 рядків), 2 README, `plugin.json`, `package.json`. Команд (`commands/`) і workflows (CI) немає. Самого застосунку немає: ні `src/`, ні `tsconfig`, ні `biome.json`, ні CI; `package.json` має лише scripts без залежностей, тож `npm run check` з CLAUDE.md не працює «з коробки».
- **Якість, коротко.** Найкраще: 5 коротких path-scoped rules і `CLAUDE.md` (правила Next 16: `proxy.ts`, `await params`, Cache Components). Середнє: skills, це підручники на 250-500 рядків, більшість Claude вже знає, а приклади подекуди кривi (`class=` у JSX, відсутній імпорт `db`, `ViewTransition` з `react` як «stable», перевірити). Найгірше: 7 агентів, ~70% вода (вигадане «Query context manager», фальшиві JSON-прогреси, заздалегідь написані «Delivery notification», «Integration with other agents», які не можуть працювати, бо субагенти не викликають одне одного, вигадані цілі «coverage >85%», «Lighthouse 98»).
- **Hooks з реальними помилками** (розділ 4): помилки ховаються в `/dev/null`, regex-блок надто грубий, Stop-hook може зациклитись.
- **Новизна для харнесу.** Мало. Корисні ідеї: frontmatter агентів (`isolation`, `memory`, `permissionMode`, `skills:`), `SubagentStop`-перевірка, правило «нова CLAUDE.md-вимога живе у `paths:`-rules». Решта або вже є в харнесі, або закрита сторонніми skills.

## 2. Повний інвентар

### 2.1 Конфігурація й документи

| Компонент | Шлях (EXT/…) | Що робить | Якість | Покриття в харнесі |
|---|---|---|---|---|
| CLAUDE.md | `/CLAUDE.md` | 4 «Operational Guidelines» (plan mode, `tasks/lessons.md`, verify before done, elegance), стек, 14 правил (named exports, `proxy.ts`, `await params`, Cache Components, React Compiler), a11y, `@README.md`, `@package.json` | Рядки «bump PATCH за кожну версію», «update README за кожну версію», «tests for all generated code», «always latest stable» шкодять: примушують до зайвих правок і не перевіряються | Часткове: правила Next є в `nextjs`-rules і `next-docs`; версії й changelog робить `releases` без участі моделі |
| settings.json | `/.claude/settings.json` | allow: `npm run *`, `node *`, git add/commit/checkout/worktree, docker compose, gh pr/issue; deny: `rm -rf *`, `git push --force *`, `git reset --hard *`, `Read(.env)`, `Read(.env.*)`, `Read(./secrets/**)`; 5 hook-записів | `Bash(node *)` дозволяє довільний код, тож deny мало дає; дивний `npx next telemetry *` | Часткове: харнес мерджить `settings` модулів, `guard` hook; deny на `.env` не знайдено (див. 3.8) |
| README, skills/README | `/README.md`, `/.claude/skills/README.md` | таблиці агентів, skills, hooks, rules; Getting Started | Довідкові | Є власні README |
| plugin.json | `/.claude-plugin/plugin.json` | метадані `frontend-plugin` | Декоративний: Claude Code шукає `agents/`, `skills/`, `hooks/hooks.json` у корені плагіна, не в `.claude/` | Харнес справжній плагін |
| package.json | `/package.json` | лише scripts (`check`, `lint`, `test`, `e2e`) | Без залежностей | Харнес додає scripts і devDependencies по модулях |

### 2.2 Агенти (всі 7 мають однакове клішé)

Усі агенти: frontmatter з `model`, `maxTurns`, `memory: project`, `skills:` (preload), по 166-264 рядки, секції «Communication Protocol / Development Workflow / Integration with other agents / Delivery notification».

| Агент | Шлях | Frontmatter | Суть | Покриття |
|---|---|---|---|---|
| `frontend-engineer` | `EXT/.claude/agents/frontend-engineer.md` | Sonnet, worktree, skills react-nextjs + design-patterns, hook auto-lint | Пише React/Next код | Агентів у харнесі немає; роль у харнесі виконують rules + skills у головній сесії |
| `code-reviewer` | `EXT/.claude/agents/code-reviewer.md` | Opus, `permissionMode: plan`, без Write/Edit, effort max, skills code-quality + accessibility-patterns | Чекліст рев'ю TS/React/Next/a11y/perf/security, формат виводу | Часткове: `feature` skill має security review і browser check; окремого reviewer немає |
| `ui-ux-engineer` | `EXT/.claude/agents/ui-ux-engineer.md` | Sonnet, worktree | Дизайн-система, Tailwind, Motion | Часткове: `frontend-design`, `shadcn`, `web-design-guidelines` (сторонні) |
| `accessibility-specialist` | `EXT/.claude/agents/accessibility-specialist.md` | Opus, effort max, worktree | WCAG 2.2, ARIA, focus | Часткове: jsx-a11y strict, oxlint a11y, axe у playwright-fixtures, `web-design-guidelines` |
| `performance-engineer` | `EXT/.claude/agents/performance-engineer.md` | Sonnet, read-only | CWV, bundle | Часткове: модуль `page-speed` (вимірювання curl і Chrome DevTools MCP, бюджети), `vercel-react-best-practices` |
| `security-engineer` | `EXT/.claude/agents/security-engineer.md` | Opus, read-only | XSS, CSP, CSRF, залежності | Часткове: `security`-rules, eslint-plugin-security, `security-audit` skill |
| `devops-engineer` | `EXT/.claude/agents/devops-engineer.md` | Sonnet, worktree, PreToolUse block-dangerous | CI/CD, Docker | Часткове: модулі `ci`, `releases`; Docker не покритий (не потрібно) |

### 2.3 Skills

| Skill | Шлях | Суть | Покриття (за реальним текстом) |
|---|---|---|---|
| `react-nextjs` + 5 references (components, data-fetching, state, styling, testing) | `EXT/.claude/skills/react-nextjs/` | Шаблони Server/Client/Cache Components, Server Action, `proxy.ts`, View Transitions; MUST/MUST NOT | Повне, сторонніми: `vercel-react-best-practices` (70 правил: waterfalls, bundle, server, rerender, rendering), `vercel-composition-patterns`; Next-специфіка в `next-docs`, `skills-react.md` |
| `code-quality` | `EXT/.claude/skills/code-quality/SKILL.md` | DRY/KISS/YAGNI, TS-перевірки, формат рев'ю, рівні серйозності | Часткове: лінтери, knip, dupes, CLAUDE.md користувача. Формат рев'ю з severity в харнесі немає (мало цінний) |
| `design-patterns` | `EXT/.claude/skills/design-patterns/SKILL.md` | Composition, compound components, hooks, render props, discriminated unions | Повне: `vercel-composition-patterns` (compound components, без boolean props, children замість render props, `use()`) |
| `performance-patterns` | `EXT/.claude/skills/performance-patterns/SKILL.md` | LCP/INP/CLS, bundle, Cache Components, приклад Lighthouse CI budget, `SpeedInsights` | Повне: `page-speed` (`data-loading.md`, `page-loading.md`, size-limit для react) + `vercel-react-best-practices` |
| `accessibility-patterns` | `EXT/.claude/skills/accessibility-patterns/SKILL.md` | Семантика, форми, dialog, roving tabindex, live regions, контраст, motion, axe-тест | Переважно повне, див. 3.3 |

### 2.4 Hooks

| Hook | Шлях | Подія | Що робить | Помилки |
|---|---|---|---|---|
| `auto-lint.sh` | `EXT/.claude/hooks/auto-lint.sh` | PostToolUse Write/Edit | `npx biome check --fix` на ts/js/json/css | `2>/dev/null` і `exit 0`: помилки лінтера Claude не бачить, хоча коментар каже інакше; працює лише з npm (перевіряє `node_modules/.package-lock.json`) |
| `block-dangerous.sh` | `EXT/.claude/hooks/block-dangerous.sh` | PreToolUse Bash | regex-блок `rm -rf /`, `rm -rf .`, `rm -rf *`, `dd if=`, force-push main, `DROP TABLE`, `TRUNCATE` | Блокує нешкідливе (`rm -rf ./node_modules`, `rm -rf /tmp/x`), блокує `DROP TABLE` навіть у тексті, обходиться (`rm -fr`, `rm -r -f`) |
| `session-context.sh` | `EXT/.claude/hooks/session-context.sh` | SessionStart | гілка, кількість змін, останній коміт, версія, чи є залежності, Node; пише `NODE_ENV` у `CLAUDE_ENV_FILE`; попереджає про `.env` без `.env.example` і про `middleware.ts` | Перевірка middleware лише `src/middleware.ts` і лише коли є `next.config.ts` |
| `stop-verification.sh` | `EXT/.claude/hooks/stop-verification.sh` | Stop, SubagentStop | `npx tsc --noEmit --pretty false 2>/dev/null`, exit 2 при помилці | Вивід tsc викинуто, Claude отримує лише загальне повідомлення; не перевіряє `stop_hook_active`, тож може зациклитись; Biome згаданий у коментарі, але не запускається; `--noEmit` суперечить правилу харнесу `tsc -b` |

### 2.5 Rules (path-scoped, по ~10 рядків)

| Rule | Шлях | Суть | Покриття |
|---|---|---|---|
| `components.md` | `EXT/.claude/rules/components.md` | named exports, Server за замовчуванням, `"use client"` на листі | Часткове: `structure-nextjs.md`, `vercel-react-best-practices` |
| `security.md` | `EXT/.claude/rules/security.md` | Zod на межі, без секретів у клієнті, CSP, sanitize; glob `src/app/**/proxy.ts` | Є `security-nextjs.md` / `security-react.md` (server-only, auth у кожній action, `NEXT_PUBLIC_`, DOMPurify). Glob у шаблоні не збігається зі звичним `src/proxy.ts`, тож частина правила не спрацює |
| `server-actions.md` | `EXT/.claude/rules/server-actions.md` | Zod v4 `z.flattenError`, `updateTag`, `revalidateTag(tag,"max")`, `refresh()` | Часткове: `external-requests.md` (updateTag), `next-docs`, `libraries` (Zod). Деталі API Zod 4 не покриті, але їх дає Context7 |
| `styling.md` | `EXT/.claude/rules/styling.md` | Tailwind 4, без inline-стилів | Часткове: модуль `tailwind`, `shadcn`, `frontend-design` |
| `testing.md` | `EXT/.claude/rules/testing.md` | порядок запитів RTL (`getByRole` першим), `userEvent` замість `fireEvent`, MSW, `waitFor`/`findBy`, одна axe-перевірка на маршрут в E2E | Див. 3.2 |

## 3. Ідеї, яких немає в харнесі (дедуплікація, за вердиктом)

Критичних немає. Нижче: що саме є, що вже закрито чим, і вердикт.

### 3.1 Загальні агенти з preload skills, `isolation`, `memory`, `permissionMode`: важливо

**Що.** Агент у `.claude/agents/*.md` зі frontmatter, який жорстко задає модель, права й набір skills:

```
model: opus / permissionMode: plan / disallowedTools: Write, Edit
skills: [code-quality, accessibility-patterns]     # завантажуються в контекст агента
isolation: worktree / memory: project / maxTurns: N
hooks: PostToolUse ... (прив'язані до агента)
```

**Як працює.** `skills:` в frontmatter підвантажує повний текст skill у контекст субагента при старті, тож він «знає, які best practices» без того, щоб модель вирішувала, чи викликати skill. `permissionMode: plan` + `disallowedTools` дають справді read-only рев'юера, `isolation: worktree` ізолює імплементатора.

**Якість.** Механізм хороший, наповнення шаблону погане (вода, вигадані протоколи). Помилка в hooks агентів: відносний шлях `.claude/hooks/auto-lint.sh` ламається у worktree, треба `"$CLAUDE_PROJECT_DIR"/...`.

**Покриття.** Немає. Харнес не має `agents/`; роль «коли який skill» виконує `skills-react.md` (викликай `frontend-design`, `shadcn`, Vercel skills перед екраном, `web-design-guidelines` як рев'ю після). Тобто вибір skill уже закладений правилом, але лише для React-стеків і лише в головній сесії.

**Вердикт: важливо** (для побажання користувача про загальних агентів). Не 7 агентів, а три за ролями, без привʼязки до стеку: `implementer` (пише за планом, worktree, skills стеку), `reviewer` (read-only, plan mode, після імплементації), `designer` (екрани, перед `frontend-design`/`shadcn`/`web-design-guidelines`). Тіло кожного 20-40 рядків: «коли мене викликати, які skills підвантажити, що повернути». Список skills складати під стек при `setup`, а не вшивати. Без «Query context manager», без фальшивих метрик.

### 3.2 Правила Testing Library, userEvent, MSW: добре мати (не прогалина)

**Що.** `testing.md` шаблону: `getByRole` перший у порядку запитів, `userEvent` замість `fireEvent`, MSW для мережі, `findBy`/`waitFor` замість sleep.

**Перевірка за текстом.**
- `javascript-testing-patterns` (сторонній, ставить `node-practices`), рядок 496: «Test React components by rendering them and querying by role, placeholder, or test ID ... Prefer semantic queries (`getByRole`, `getByPlaceholderText`) over `data-testid`.» Тобто пріоритет запитів уже є, хоч і одним рядком, без повного порядку (`getByLabelText`, `getByText` і далі).
- MSW: `vitest/.../tests-unit.md` рядок 12 і `external-requests.md` рядок 20: «Tests never call a live or paid service: mock HTTP with `msw`»; `libraries/sections.json` має секцію MSW. Покрито власними правилами.
- `userEvent` проти `fireEvent` і `findBy`/`waitFor`: у харнесі й у `javascript-testing-patterns` не знайдено (grep `userEvent|fireEvent|waitFor|findBy`: порожньо). Для E2E waiting rules є в `tests-e2e.md`, але це Playwright, не RTL.

**Вердикт: добре мати.** Попередній прохід назвав це прогалиною; насправді закрито на 70%. Залишок: 2-3 рядки в `tests-unit.md` для react-стеку: `userEvent` замість `fireEvent`, `findBy*` для асинхронного, `getByRole` першим. Окремий skill не потрібен. Лише якщо RTL реально є в проєкті (є в `knip.json` як відомі залежності).

### 3.3 Доступність (a11y): не прогалина, дрібні залишки: добре мати

**Що.** Агент `accessibility-specialist` і skill `accessibility-patterns` (WCAG 2.2, ARIA, focus, контраст, motion, axe).

**Перевірка за текстом.** `web-design-guidelines` (`references/command.md`, прочитаний повністю) містить: focus states (`focus-visible`, заборона `outline-none` без заміни), `aria-label` на кнопках-іконках, мітки форм, `aria-live`, skip link, `prefers-reduced-motion`, заборону `transition: all`, віртуалізацію, dark mode, i18n, hydration. До цього харнес додає: `eslint-plugin-jsx-a11y` strict як error (`web/eslint/nextjs/eslint.config.mjs`, `web/eslint/react/eslint.config.mjs`), a11y-плагін oxlint (`.oxlintrc.json`), axe в `tests/fixtures.ts` (`AxeBuilder`, перевірка на кожен `goto`, `expectAccessible`). `shadcn` додає: `DialogTitle`/`SheetTitle` обов'язкові, `aria-invalid` для полів. `frontend-design`: «visible keyboard focus, reduced motion respected, visually accessible».

**Чого справді немає ні в харнесі, ні в skills:** числові контрасти WCAG (4.5:1 / 3:1), мінімальний розмір цілі дотику (44px / 24px у WCAG 2.2), керування фокусом у діалозі (trap, повернення фокусу; Radix і shadcn роблять самі), roving tabindex, `forced-colors`. Axe у E2E ловить контраст автоматично, тож реальна дірка лише «44px цілі дотику» і «forced-colors».

**Вердикт: добре мати**, причому на рівні одного рядка в уже наявному правилі, не агента й не skill. Не прогалина.

### 3.4 `SubagentStop`-перевірка (verification у субагента): добре мати

**Що.** Той самий `stop-verification.sh` зареєстровано і на `Stop`, і на `SubagentStop`: субагент не завершується, поки `tsc` падає.

**Покриття.** Харнес має `check-all` на `Stop` головної сесії (усі перевірки, не лише tsc). Для `SubagentStop` перевірки немає: якщо делегувати імплементацію субагенту (3.1), його результат не перевірений до повернення.

**Якість.** Реалізація шаблону слабка (вивід ховається, без `stop_hook_active`). Ідея варта, реалізація ні.

**Вердикт: добре мати**, і лише разом з 3.1: якщо зʼявляться агенти, зареєструвати `check-all.sh` ще й на `SubagentStop`.

### 3.5 `SessionStart` з контекстом гілки й версії, `NODE_ENV` через `CLAUDE_ENV_FILE`: не варто

**Покриття.** Є `session-start`, `node-version.sh` (модуль `core`). Попередження про `.env` без `.env.example` робить `env-sync`. Попередження про `middleware.ts` замість `proxy.ts`: `security-nextjs.md` вже має `middleware.ts` і `proxy.ts` у `paths:`, а `next-docs` дає актуальні правила Next 16. `NODE_ENV` через `CLAUDE_ENV_FILE`: дрібниця, не потрібна.

**Вердикт: не варто.** Усе або є, або дрібне.

### 3.6 `tasks/lessons.md` цикл самовдосконалення: не варто

**Що.** CLAUDE.md просить після кожної поправки користувача дописувати урок у `tasks/lessons.md` і читати його на старті.

**Покриття.** Повне і краще: skill `self-improve` (в кінці feature шукає проблеми харнесу з сесії, користувач схвалює, правка йде в rule/skill/hook, а не у файл, який ніхто не читає); харнес має `tasks/` і `IDEAS.md`. Окремий журнал уроків дублює пам'ять і, за правилами користувача, «що має жити, іде туди, де використовується».

**Вердикт: не варто.**

### 3.7 Lighthouse CI з бюджетом: добре мати

**Що.** У `performance-patterns` приклад workflow `lighthouserc` з порогами (perf ≥ 0.9 тощо).

**Покриття.** `page-speed` міряє реально (curl, Chrome DevTools MCP), `page-speed/react` має size-limit для бандлу, `ci` ганяє перевірки. Lighthouse CI в CI немає. Це приклад-код у skill, а не механізм у шаблоні.

**Вердикт: добре мати**, лише якщо користувачу потрібен автоматичний бюджет швидкості в CI. Як окремий необов'язковий модуль, не як скіл. Інакше не варто: Lighthouse у CI нестабільний за шумом, а `page-speed` уже міряє з реальними цілями.

### 3.8 Deny на читання `.env` і секретів у settings: важливо (перевірити)

**Що.** `deny: Read(.env), Read(.env.*), Read(./secrets/**)`.

**Покриття.** У `H/modules` grep на `Read(.env` не знайшов, але я не перечитував весь `settings`-блок у `modules.json`; `guard` hook і модуль `security` можуть це покривати іншим способом. Перевірити перед рішенням. Якщо справді немає: це реальна дірка безпеки (модель може прочитати секрети й вивести їх у контекст, логи, транскрипт), хоч і мала за обсягом (3 рядки у `settings`).

**Вердикт: важливо, але спершу перевірити.** Не «критично», бо не доведено, що дірка є. Потрібен тест: у проєкті з харнесом спробувати `Read(.env)`.

### 3.9 Zod 4 / Next 16 API-деталі в rules: не варто

`z.flattenError`, `revalidateTag(tag,"max")`, `refresh()`, `await params`: це знання версій, яке швидко старіє. Харнес правильно віддає це на `context7` і `next-docs` (актуальні доки замість вшитих у rule). **Вердикт: не варто.**

### 3.10 Біоми й npm-специфіка: не варто

Biome як лінтер (харнес: ESLint + oxlint + prettier, свідомий вибір), `npx` у hooks без перевірки менеджера пакетів, жорстко npm. Не стосується.

## 4. Де харнес гірший

1. **Агентів немає взагалі**, а в шаблоні їх 7 (3.1). Через це немає ізольованих `worktree`-виконавців і справді read-only рев'юера на рівні прав. Шаблонні агенти слабкі за змістом, але за механікою frontmatter (`skills:`, `permissionMode`, `isolation`) шаблон вказує напрям, якого в харнесі ще нема.
2. **Немає `SubagentStop`** (3.4).
3. **Можливо немає deny на `.env`** (3.8), треба перевірити.
4. **Пріоритет запитів RTL і `userEvent`** лише одним рядком у стороннього skill (3.2).
5. **Числові a11y-пороги** (44px цілі дотику, forced-colors) ніде не зафіксовані (3.3), крім автоматичного контрасту від axe.

Шаблон краще за харнес у коротшій формі rules: 10 рядків на файл із `paths:`. Харнеські rules довші, але вони й містять причини, тож це радше стиль, не дефект.

## 5. Де харнес кращий

1. **Весь життєвий цикл.** Шаблон: клон і забути. Харнес: установка по модулях, merge правок користувача, `update`, версії й тег кожного плагіна, `audit` наявного коду, тести самого плагіна (`tests/`).
2. **Реальні перевірки.** Шаблон: biome без виводу, tsc із `--noEmit` у Stop. Харнес: `check-all` з усіма модулями (tsc `-b`, eslint, oxlint, knip, dupes, vitest, playwright), вивід повертається моделі.
3. **Вимірювання швидкості.** `page-speed` (curl, Chrome DevTools MCP, цілі), у шаблона лише цифри «Lighthouse 98» без механізму.
4. **Безпека й гігієна.** `security`-rules по стеках, eslint-plugin-security, `security-audit` skill, `server-only`, auth у кожній action, `external-requests.md` (таймаути, ретраї, backoff), `open-source` skill (секрети в історії).
5. **Сторонні skills замість копіювання.** Харнес ставить `vercel-react-best-practices` (70 правил), `vercel-composition-patterns`, `web-design-guidelines`, `frontend-design`, `shadcn`, `playwright-cli`, а шаблон переписує їх гірше (`react-nextjs`, `design-patterns`, `performance-patterns`, `accessibility-patterns` майже цілком дублюють їх).
6. **Процес фічі.** `feature` skill: spec, plan, тести першими, browser check, e2e, security review, self-improve. У шаблону лише «use plan mode» одним рядком.
7. **Hooks без помилок шаблону.** Не ховають вивід, не блокують безпечне, не зациклюються.
8. **Релізи й комміти.** `commitlint`, `releases`, `ci`, `env-sync`, `i18n`, `context-size`.

## 6. Стек-специфічне (коротко)

- **Next.js 16:** `proxy.ts` замість `middleware.ts`, `await params`, Cache Components, `updateTag`/`revalidateTag(tag,"max")`/`refresh()`, View Transitions, React Compiler. Покрито `next-docs` + `context7`; вшивати версії в rules не варто.
- **Zod 4:** `z.flattenError`, імпорт `zod/v4` (у шаблоні сумнівний). Покрито `libraries` + Context7.
- **Біоми й npm:** не стосується (харнес на ESLint/oxlint).
- **Zustand, TanStack Query, Motion:** у шаблоні лише приклади в references; харнес вибирає бібліотеки через `libraries` skill.
- **Docker, `docker compose` у allow:** не потрібно зараз.

## 7. Висновок (за пріоритетом)

1. **Перевірити `deny` на `.env`/`secrets` у settings харнесу** (3.8): якщо немає, додати три рядки. Єдине, що може бути реальною дірою безпеки.
2. **Три загальні агенти** `implementer`, `reviewer`, `designer` з preload `skills:` і правами через frontmatter, список skills складати під стек при `setup` (3.1). Це відповідає побажанню користувача; взяти з шаблону лише механіку frontmatter (абсолютні шляхи hooks через `$CLAUDE_PROJECT_DIR`), без води.
3. **`check-all` на `SubagentStop`** разом з агентами (3.4).
4. **2-3 рядки в `tests-unit.md`** для react: `userEvent`, `findBy*`, порядок запитів (3.2).
5. **Один рядок про цілі дотику 44px і forced-colors** у наявне react-правило (3.3), не агент і не skill.
6. Lighthouse CI: лише як необов'язковий модуль, якщо потрібен (3.7).
7. Не брати: `lessons.md`, `SessionStart`-контекст, Biome, вшиті API-деталі Zod/Next, агентів-клішé, skills-підручники.

Попередній прохід переоцінив: a11y і Testing Library не є прогалинами (закриті `web-design-guidelines`, jsx-a11y, axe-фікстурами, `javascript-testing-patterns`, MSW-правилами); справжні залишки дрібні.

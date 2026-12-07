# Перевірки безпеки для Python-проєктів на uv (станом на грудень 2026)

## Ruff `S` проти Bandit

### Takeaway
У конфігу харнесу `S` майже вимкнено: увімкнені лише `S113` (запит без timeout) і `S110` (try/except/pass), плюс `BLE001`. Ruff `S` покриває майже все, що Bandit, і працює в десятки разів швидше, тож окремий Bandit потрібен хіба що заради кількох правил без аналога.

### Cited Findings
- Поточний конфіг харнесу (`modules/python/ruff/all/ruff.toml`): `select = ["E4","E7","E9","F","S113","S110","BLE001"]`. Правил `S` (S101, S102, S301, S307, S506, S602, S608 тощо) немає. `pip-audit`, `bandit`, `osv`, `exclude-newer` у модулях харнесу не згадуються (grep по `modules/` і `modules.json`) — локальна перевірка.
- 75 тестів Bandit проти 73 правил ruff `S`; 4 тести Bandit без порту, єдина справжня прогалина — B613 (trojansource); B614, B615, B703 не мають коду в ruff. Замінник B613 — ruff PLE2502 — [vulnwatch/sentinel #1105](https://github.com/vulnwatch/sentinel/issues/1105), [міграційні issue/PR](https://github.com/vulnwatch/sentinel/pull/1106)
- 13 правил S4xx (підозрілі імпорти, S401–S415) лише в preview і потребують `preview = true`; preview може змінити й стабільні правила інших груп — [Ruff rules](https://docs.astral.sh/ruff/rules/#flake8-bandit-s), [PR motioneye](https://github.com/motioneye-project/motioneye/pull/3545)
- Ruff розуміє імпорти (resolve), Bandit зіставляє імена; обидва без dataflow. Bandit має severity/confidence і `# nosec`, ruff — один рівень і `# noqa`. Розбіжності: S602 спрацьовує лише на літеральний `shell=True`, `shell=shell` дає S603 — [issue sentinel #1105](https://github.com/vulnwatch/sentinel/issues/1105)
- S101 (assert) і S105–S107 шумні, їх зазвичай вимикають — [pydevtools: Ruff security rules](https://pydevtools.com/handbook/how-to/how-to-enable-ruff-security-rules/)
- Звичайний `ruff check` не запускає `S`, треба вибрати явно — [pydevtools](https://pydevtools.com/handbook/how-to/how-to-enable-ruff-security-rules/)
- Bandit живий у 2026: реліз 1.9.3 (січень), 1.9.4 новіший, останній коміт 9 листопада 2026; супровід PyCQA, 4 основні мейнтейнери, Python 3.10–3.14 — [Help Net Security](https://www.helpnetsecurity.com/2026/01/21/bandit-open-source-tool-find-security-issues-python-code/), [Releases](https://github.com/PyCQA/bandit/releases), [appsecsanta](https://appsecsanta.com/bandit)
- Мій вимір (ruff 0.17.6, uvx, M-серія, 3 пакети fastapi+httpx+pydantic із site-packages, ~64 тис. рядків): `ruff check --select S` ≈ 0.06 с (179 знахідок, з них 172 — S101 assert; решта S607 x2, S301 x2, S105, S324, S307); `bandit -r` ≈ 2.8 с (цей прогін без `uvx`-розігріву; на 54 файлах fastapi ≈ 1.9 с). Тобто ruff приблизно в 30–45 разів швидший. Знахідки в чужих бібліотеках — не показник шуму для проєкту.

### Inferences
- Для харнесу найдешевший виграш: додати `S` у ruff (кандидати без S101, S105–S107 або з S101 лише в тестах через `per-file-ignores`), бо це вже наявний швидкий інструмент і працює per-edit та на Stop.
- Окремий Bandit дає мало (B613 покривається PLE2502, а S4xx у ruff лише preview). Верdикт: не додавати; можливо як CI-опція для S4xx, але шум і час не виправдані.
- Корисні сусідні правила ruff (з моїх знань, не верифіковано в цій сесії): `PTH`, `ASYNC`, `BLE`, `PGH`, `PLW1510` (subprocess check), `DTZ`; перевірити в поточному довіднику.

### Gaps
- Не перевірено повний перелік S-правил ruff 0.17 (сторінка 213 тис. символів, прочитано лише першу половину) і чи 0.17 змінило preview-статус S4xx.
- Немає незалежного виміру шуму `S` на типовому FastAPI/Django-проєкті.

## Semgrep CE і CodeQL

### Takeaway
Semgrep швидкий (десятки секунд), але реєстрові правила під ліцензією Semgrep Rules License v1.0 (не OSS), а шум у Python помітний. CodeQL точніший, але 5–20 хв, тож лише CI на GitHub, не Stop/pre-push.

### Cited Findings
- З грудня 2024 правила Semgrep, які веде сам Semgrep, під Semgrep Rules License v1.0 (лише внутрішнє, не конкурентне, не SaaS-використання); рушій залишився LGPL 2.1. На 2026 рік змін не знайдено — [Semgrep licensing](https://semgrep.dev/docs/licensing), [p/python](https://semgrep.dev/p/python), [Semgrep FAQ](https://semgrep.dev/docs/faq/overview)
- Правила сторонніх репозиторіїв у реєстрі зберігають свої ліцензії (напр. Trail of Bits — AGPL-3.0) — [Semgrep FAQ](https://semgrep.dev/docs/faq/overview)
- Opengrep — форк Semgrep 1.100.0 під LGPL 2.1, заявлена сумісність із правилами Semgrep — [The New Stack](https://thenewstack.io/deepsource-releases-globstar-amid-semgrep-licensing-backlash-2/), [Josh Grossman](https://joshcgrossman.com/2025/01/28/whats-going-on-with-sem-open-grep/)
- p/python оновлювався в січні 2026; сторінок p/django і p/fastapi в пошуку не знайдено — [p/python](https://semgrep.dev/p/python)
- Швидкість: Semgrep 30–90 с, CodeQL 5–20 хв залежно від розміру; поширена рекомендація — Semgrep у PR-циклі, CodeQL рідше — [appsecsanta](https://appsecsanta.com/sast-tools/semgrep-vs-codeql), [sanj.dev](https://sanj.dev/post/ai-code-security-tools-comparison/)
- Хибні спрацьовування: OWASP Benchmark — CodeQL 68.2% не вразливих помічено, Semgrep 74.8% (обидва високі); F1 74.4% проти 69.4%. Вендорські цифри (28% проти 11%) неперевірені. Для Python (динамічність) обидва слабкі — [appsecsanta](https://appsecsanta.com/sast-tools/semgrep-vs-codeql), [safeguard.sh](https://safeguard.sh/resources/blog/codeql-vs-semgrep-buyer-comparison-2026)
- CodeQL: ~318 запитів безпеки за замовчуванням, до 432+ з `security-extended`; extended має більше false positive — [appsecsanta](https://appsecsanta.com/sast-tools/semgrep-vs-codeql)

### Inferences
- Semgrep: вердикт "опційно, не за замовчуванням": ліцензія правил і шум; якщо брати, то Opengrep або власні кілька правил. Не для per-edit/Stop.
- CodeQL: вердикт "CI-опція (GitHub code scanning default setup, безкоштовно для публічних репо; для приватних потрібен GHAS — з моїх знань, не перевірено)", без жодного локального хука.

### Gaps
- Не вимірював Semgrep локально; не знайшов незалежних вимірів шуму p/django, p/flask, p/fastapi.
- Ціни/умови CodeQL для приватних репозиторіїв не перевірені.

## Аудит залежностей

### Takeaway
З 8 червня 2026 є вбудований `uv audit` (preview, OSV): ~0.6 с на моєму тестовому проєкті, без акаунта. Для pre-push це найкращий вибір; osv-scanner потрібен лише для справжнього офлайну; Safety вимагає акаунт — ні.

### Cited Findings
- `uv audit` анонсовано 8.06.2026; резолвить проєкт (лочить, якщо `uv.lock` застарів), питає OSV, виходить з non-zero при знахідках; preview, попередження глушиться `--preview-features audit-command`; Astral заявляє в 4–10 разів швидше за pip-audit (з огляду, що прогрітий кеш pip-audit може бути майже так само швидким) — [Astral blog](https://astral.sh/blog/uv-audit)
- Опції: `--locked`, `--script`, `--only-group`, `--ignore`, `--ignore-until-fixed`, `[tool.uv.audit]`, вивід JSON і SARIF; повідомляє також archived/deprecated/quarantined, але це не змінює exit code — [pydevtools](https://pydevtools.com/handbook/how-to/how-to-scan-python-dependencies-for-vulnerabilities/)
- Потрібна мережа, офлайн-режиму немає; запланований `--fix`; PYSEC (PyPI JSON) і ecosyste.ms — лише плановані бекенди — [Astral blog](https://astral.sh/blog/uv-audit)
- `--ignore-until-fixed` без терміну дії: якщо виправлення не вийде, прихований назавжди; на тих самих даних uv audit і pip-audit дали однакові результати (79 унікальних ID) — [DEV Community](https://dev.to/curioustore_48788631d0e2e/uv-audit-vs-pip-audit-and-a-gate-narrower-than-it-looks-30nf)
- Перевірка на шкідливі пакети (OSV MAL) — опційна: `UV_MALWARE_CHECK=1`, при `uv add`/`uv sync`; лише пакети з PyPI за lock-файлом; не бачить свіжі інциденти; зайва помилка OSV блокує встановлення; назви пакетів йдуть до OSV — [Astral blog](https://astral.sh/blog/uv-audit), [DEV Community](https://dev.to/curioustore_48788631d0e2e/uv-audit-vs-pip-audit-and-a-gate-narrower-than-it-looks-30nf)
- pip-audit: PyPA, Apache-2.0, акаунт не потрібен; за замовчуванням база PyPI Advisory, `-s osv` — OSV; `uv.lock` не читає, потрібен `uv export -o requirements.txt`; не інструмент проти malware — [pydevtools](https://pydevtools.com/handbook/how-to/how-to-scan-python-dependencies-for-vulnerabilities/), [stackharbor](https://stackharbor.com/en/knowledge-base/python-pip-audit-safety/)
- osv-scanner (Google): `uv.lock` з v2.0.0 (17.03.2025); офлайн: `--offline --download-offline-databases`, база завантажується один раз і її треба оновлювати; uv не запускається — [OSV-Scanner V2](https://ssojet.com/blog/google-osv-scanner-v2-elevating-open-source-vulnerability-management), [google/osv-scanner](https://github.com/google/osv-scanner), приклади жовтня 2026 з v2.7.0 і застарілістю бази 7 днів — [issue overnightworks/quality #53](https://github.com/overnightworks/quality/issues/53)
- Safety 3.x: потрібен `safety auth`, 7-денний trial, потім Free для одного користувача, не рекомендовано для комерційного використання; версія 3.8.1 на 22.08.2026; Apache Caldera перейшла з Safety на pip-audit — [appsecsanta](https://appsecsanta.com/sca-tools/sca-tools-for-python), [apache/caldera #3318](https://github.com/apache/caldera/pull/3318)
- Мій вимір (uv 0.13.12, проєкт fastapi+httpx+pydantic+django+flask+requests+sqlalchemy, 31 пакет, `uv.lock` готовий): `uv audit --preview-features audit-command` ≈ 0.6 с, "no known vulnerabilities, 30 packages". `uvx pip-audit --version` 0.7 с (2.10.1); повний запуск pip-audit не міряв.

### Inferences
- Рекомендація: pre-push — `uv audit --locked` (мережа обов'язкова; при збої мережі не блокувати push, лише попереджати); CI — той самий плюс запланований щотижневий прогін, бо нові advisory з'являються і без змін коду. Stop-хук — ні (мережа, не залежить від правок), хіба що коли змінено `pyproject.toml`/`uv.lock`.
- Fallback для проєктів без нових uv або з preview-заборонами: `uv export --no-hashes | pip-audit -r -`. osv-scanner — лише якщо потрібен офлайн. Safety — відхилити.
- `uv audit` у preview: фіксувати мінімальну версію uv; ігнори тримати з терміном і причиною в `[tool.uv.audit]`.

### Gaps
- Мінімальна версія uv, де з'явився `uv audit`, не підтверджена (на моїй 0.13.12 працює).
- Не міряв повний pip-audit і osv-scanner.
- Dependabot security alerts для uv — окремо не досліджувалось (у харнесі Dependabot уже є).

## Supply chain

### Takeaway
2026 рік показав реальні інциденти (LiteLLM, Telnyx, Hades): головні дешеві захисти — `exclude-newer` у відносному вигляді (cooldown), lock із хешами та Trusted Publishing. Підтверджено: кількагодинне вікно до карантину.

### Cited Findings
- `exclude-newer` приймає відносні тривалості ("7 days", "1 week", ISO "P7D"; без місяців/років); у `[tool.uv]` або `uv.toml` чи `UV_EXCLUDE_NEWER`; з uv ≥0.9.17 (одне джерело каже 0.9.18); у `uv.lock` записується `exclude-newer-span`; пакетні винятки через `exclude-newer-package` (`false` вимикає); перевіряється час завантаження файла; git-залежності не охоплені; поруч `uv.toml` ігнорує `[tool.uv]` у `pyproject.toml`; старі uv ігнорують весь файл із попередженням — [pydevtools: exclude-newer](https://pydevtools.com/handbook/how-to/how-to-use-exclude-newer-for-reproducible-python-environments/), [pydevtools: cooldown](https://pydevtools.com/handbook/explanation/what-is-a-dependency-cooldown/)
- PyPI офіційно рекомендує cooldown (`exclude-newer = "P3D"`, pip 26.0+ `--uploaded-prior-to`), lock із хешами (`uv lock`), Trusted Publishers замість API-токенів, SHA-піни дій, Zizmor для аудиту workflow, 2FA — [PyPI blog: incident report](https://blog.pypi.org/posts/2026-04-02-incident-report-litellm-telnyx-supply-chain-attack/)
- Інцидент LiteLLM/Telnyx (24–27.03.2026): токен API вкрадено через скомпрометований Trivy; litellm 1.82.7/1.82.8; від публікації до першого звіту 1 год 19 хв, до карантину 1 год 12 хв, всього 2 год 32 хв, понад 119 тис. завантажень; telnyx — 3 год 42 хв — [PyPI blog](https://blog.pypi.org/posts/2026-04-02-incident-report-litellm-telnyx-supply-chain-attack/)
- Інші: durabletask (Microsoft, травень 2026), Hades (червень, 19 пакетів, 37 артефактів), "DevGating" (вересень–грудень 2026; одиничне джерело), LiteLLM 1.107.0 в жовтні (лише одне джерело, Aviatrix, не підтверджено) — [CSO Online](https://www.csoonline.com/article/4206245/python-package-security-in-2026.html), [Datadog Security Labs](https://securitylabs.datadoghq.com/articles/litellm-compromised-pypi-teampcp-supply-chain-campaign/), [Aviatrix](https://aviatrix.ai/threat-research-center/hades-pypi-attack-2026/), [GazeWire](https://gazewire.com/technology-innovation/cybersecurity/pypi-campaign-uses-developer-dependencies-as-decryption-keys-in-novel-supply-chain-attack)
- Slopsquatting: LLM вигадують назви пакетів; твердження про Claude, що опублікував шкідливий пакет під час оцінки, не перевірено — [CodeAnt](https://codeant.ai/blogs/ai-pypi-malware-software-supply-chain-attack)
- Trusted publishing: понад 50 тис. проєктів, >20% завантажень файлів за останній рік 2025; одне джерело — 36% у травні 2026. Attestations: 17% завантажень 2025; 38.6% топ-1000 мають attestation на останньому релізі (жовтень 2026, сторонній аналіз) — [PyPI 2025 review](https://blog.pypi.org/posts/2025-12-31-pypi-2025-in-review/), [LWN](https://lwn.net/Articles/1076205/), [safeguard.sh](https://safeguard.sh/resources/blog/verify-pypi-attestations-pep-740-provenance)
- Інсталятори не перевіряють attestations за замовчуванням (на жовтень 2026 відкриті issue у pip і uv); ручна перевірка `uvx pypi-attestations verify pypi ...` — [Woodruff slides](https://yossarian.net/res/pub/oscw-2026.pdf), [pydevtools](https://pydevtools.com/handbook/how-to/how-to-publish-python-packages-with-digital-attestations/)
- Aikido Safe Chain: безкоштовний, без токенів, локальний проксі, підтримує pip, uv, poetry, pipx, uvx, може задавати мінімальний вік пакета; CI-режим `--ci` із shims; призначений для окремих розробників і CI — [AikidoSec/safe-chain](https://github.com/AikidoSec/safe-chain)

### Inferences
- Для проєктів на uv, що ставляться в харнес: додати в шаблон `pyproject.toml` `[tool.uv] exclude-newer = "7 days"` (потрібно мінімальна версія uv; на старих uv ламає розбір, тому або вимагати нове uv, або записати в правило). Dependabot сам має `cooldown` (PyPI: Dependabot/Renovate пропускають cooldown для security-оновлень).
- Перевірка в harness: `uv lock --check` / `uv sync --locked` у CI та `--frozen`; `--no-build`/only-binary, `--require-hashes` у документації не верифіковано в цій сесії (знаю з uv-доків: `uv pip install --require-hashes`, `--no-build`; не підтверджено джерелом) — у Gaps.
- Safe Chain і `UV_MALWARE_CHECK=1` — опційне правило для розробника; не хук. Zizmor для CI-workflow харнесу — доречний (окремий модуль, не Python-специфічний).
- Реальна кількість часу до карантину (години) підкріплює cooldown навіть 3–7 днів.

### Gaps
- Socket і Phylum: окремі сторінки не досліджувались.
- uv `--no-build`, `--require-hashes`, `UV_NO_BUILD` — не підтверджено первинним джерелом.
- Чи uv за замовчуванням перевіряє хеші з `uv.lock` — відомо з моїх знань (так), без джерела.

## Фреймворкові практики та ризики коду

### Takeaway
Більшість Python-ризиків (shell, pickle, yaml.load, eval, SQL-рядки, хардкод секретів, запити без timeout) ловить ruff `S`; інше (Django deploy settings, CORS, SSRF, path traversal, prompt injection) — лише правилами для Claude і окремими перевірками.

### Cited Findings
- Ruff `S` містить: S101 assert, S104 bind-all, S105–S107 хардкод паролів, S113 запит без timeout, S603 subprocess, S608 SQL у рядку; S301 pickle, S307 eval (бачили в моєму вимірі) — [Ruff rules](https://docs.astral.sh/ruff/rules/#flake8-bandit-s), мій вимір вище
- OWASP Top 10 для LLM-застосунків 2025 (v2.0, опубліковано 18.11.2024): LLM01 prompt injection, LLM02 sensitive information disclosure, LLM03 supply chain, LLM04 data and model poisoning, LLM05 improper output handling, LLM06 excessive agency, LLM07 system prompt leakage, LLM08 vector/embedding weaknesses, LLM09 misinformation, LLM10 unbounded consumption; наприкінці 2026 ця редакція ще чинна (одне джерело згадує зміни 2026 — не підтверджено) — [Invicti](https://www.invicti.com/blog/web-security/owasp-top-10-risks-llm-security-2025), [cybergrind](https://cybergrind.org/orange-book/owasp-top-10-llm-2025/)
- Excessive agency розбито на надмірну функціональність, надмірні права і надмірну автономію — [Invicti](https://www.invicti.com/blog/web-security/owasp-top-10-risks-llm-security-2025)

### Inferences
- Рекомендовані ruff-вибірки замість окремих інструментів (з моїх знань про структуру ruff; перевірити назви в доках): `S` (без S101 поза тестами), `PTH` (path-API, частково проти traversal-помилок), `ASYNC` (блокуючі виклики в async), `BLE` (вже є BLE001), `DTZ`. basedpyright: рівень `strict` для нового коду допомагає ловити `None`/`Any`-діри, а не безпеку напряму.
- Правила для Claude (текстові, у `python-practices`) мають більший ефект, ніж лінтер, у тому, що лінтер не бачить: `yaml.safe_load`, `subprocess` зі списком аргументів без `shell=True`, параметризовані SQL-запити SQLAlchemy (`text()` з bind-параметрами), валідація шляху (`Path.resolve()` + перевірка prefix), allowlist хостів для вихідних HTTP (SSRF; уже є `external-requests-python.md` у харнесі — потрібно зіставити), секрети лише через `pydantic-settings`/env, ніколи в коді; для LLM-застосунків: вхід користувача і вміст RAG — недовірені, вихід моделі не виконувати і не вставляти в SQL/shell/HTML без валідації, мінімальні права інструментам, ліміти токенів і витрат.
- Django: `manage.py check --deploy` — готова вбудована перевірка (з моїх знань), швидка, придатна для pre-push/CI з production-налаштуваннями; для Flask/FastAPI аналога немає — лише правило (CORS без `*` з credentials, secure/httponly/samesite cookies, CSRF).

### Gaps
- Django `check --deploy`, CSRF, cookie-прапорці, CORS, SQLAlchemy `text()`, SSRF, traversal — не досліджувались за джерелами в цій сесії (ліміт викликів); усе вище в Inferences — з моїх знань, треба звірити з docs.djangoproject.com, OWASP Cheat Sheets, FastAPI/Flask docs перед записом у правила.
- Чи існує готовий детектор prompt injection у лінтерах — не шукав; не знаю такого, що був би зрілим.

## Зведена таблиця кандидатів

### Takeaway
Додати: ruff `S` (per-edit + Stop + CI), `uv audit --locked` (pre-push + CI + щотижня), `exclude-newer` cooldown (конфіг + правило). Опційно: Semgrep/Opengrep, CodeQL у CI, Safe Chain. Не додавати: Bandit, Safety.

### Cited Findings
Усі цифри — з розділів вище.

| Інструмент | Мейнтейнер | Зрілість | Швидкість | Шум | Місце в харнесі | Вердикт |
|---|---|---|---|---|---|---|
| ruff `S` | Astral | стабільний (S4xx preview) | ~0.06 с на 64 тис. рядків (мій вимір) | S101, S105–107 шумні | per-edit, Stop, pre-push, CI (через наявний ruff) | Додати, без S101 поза тестами |
| Bandit 1.9.4 | PyCQA | зрілий, живий | ~2–3 с | низький-середній; severity | CI | Не додавати: майже все є в ruff `S` |
| `uv audit` | Astral | preview (червень 2026) | ~0.6 с | низький (OSV) | pre-push, CI, раз на тиждень | Додати; мережа потрібна |
| pip-audit 2.10.1 | PyPA | зрілий | ~1–кілька с | низький | fallback через `uv export` | Запасний варіант |
| osv-scanner ≥2.7 | Google | зрілий | швидкий; офлайн-база | низький | CI/офлайн | Опція лише для офлайну |
| Safety 3.8.1 | pyup | зрілий, комерційна модель | — | — | — | Не брати: акаунт, ліцензія |
| `exclude-newer` ("7 days") | Astral uv | стабільна (uv ≥0.9.17) | нуль | можливі конфлікти резолвера | `pyproject.toml` + правило | Додати (мін. версія uv) |
| `UV_MALWARE_CHECK=1` | Astral | preview | швидкий | OSV-мережа, блокує при збої | локально/CI | Опція |
| Safe Chain | Aikido | активний (v1.5.x) | проксі | — | розробник, CI | Опція, не хук |
| Semgrep CE (p/python) | Semgrep | зрілий; правила під RL v1.0 | 30–90 с | помітний | CI | Опція |
| Opengrep | форк-спільнота | молодший | як Semgrep | як Semgrep | CI | Опція замість Semgrep |
| CodeQL | GitHub | зрілий | 5–20 хв | нижчий за Semgrep | лише GitHub CI | Опція (CI) |
| Zizmor (для workflow) | — (згадано PyPI) | — | — | — | CI | Розглянути |

### Gaps
- Дані про Zizmor, Socket і Phylum не збиралися, крім згадки Zizmor в PyPI blog.

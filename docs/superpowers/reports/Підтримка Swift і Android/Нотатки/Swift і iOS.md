# Swift і iOS

Дата дослідження: 2026-12-28. Версії, зірки й дати репозиторіїв отримано того дня через `gh api repos/<owner>/<repo>`, встановлення skills через `https://skills.sh/api/search`. «Локальний замір» означає запуск на цій машині: Xcode 27.3 (27C47), Swift 6.4.4, arm64.

## Як це лягає на модель харнесу

### Takeaway
Потрібні новий `language: swift`, стек (умовно `swift`, він же iOS), група `swift` і невеликий набір модулів. Найбільше нового: стек без `package.json` (як `python` і `rust`), macOS у CI і дві різні форми проєкту (SPM-пакет та Xcode-проєкт).

### Cited Findings
- Стеки зараз: `react`, `nextjs`, `node`, `python`, `rust`, `electron`; мови `js`, `python`, `rust`; файли модуля розкладаються `all/` → `<language>/` → `<stack>/`; стек у власній теці поруч з іншим оформлюється як `addon` з `package` (зараз це npm workspace) — [CLAUDE.md плагіна](/Users/dvasyliev/Projects/plugins/claude-plugins-dev/plugins/codebase-harness/CLAUDE.md)
- Модуль може приносити `checks`/`fileChecks`, `turnScript`, `mcpServers`, `skills` (зі `when`), `plugins` (`<name>@<marketplace>`), `install`, `gitignore` — [CLAUDE.md плагіна](/Users/dvasyliev/Projects/plugins/claude-plugins-dev/plugins/codebase-harness/CLAUDE.md)

### Inferences
- Детект стека: `Package.swift`, `*.xcodeproj` або `*.xcworkspace`. Дві форми краще розрізняти всередині одного стека (як `when.files`), а не двома стеками.
- `scripts` харнесу живуть у `package.json`; для Swift без npm треба той самий спосіб, яким обходяться `python` і `rust` (це треба звірити в `modules.json` перед проєктуванням).
- Орієнтовні модулі: `swift-format` (required), `swiftlint` (linter), `swift-build` (required, перевірка компіляції), `swift-test`, `periphery` (optional), `swift-practices` (skills + rule), `xcode-agent` (Apple plugin / MCP), `ios-ui-check` (гілка наявного `ui-check`), а в `security`, `ci`, `releases`, `dependency-updates`, `dupes`, `libraries` додати `by.swift`.
- Моно-репо «бекенд + iOS» потребує `addon` без npm workspace; чинний `addon` прив'язаний до npm (`package`), отже це окрема робота в `apply.mjs`.

### Gaps
- `apply.mjs` і `modules.json` детально я не аналізував (лише CLAUDE.md і docs/modules.md); обсяг змін у коді не оцінений.

## Форматер, лінтер, компілятор, мертвий код, тести, аудит, секрети, релізи, CI

### Takeaway
Форматер: вбудований `swift-format` (нуль встановлень). Лінтер: SwiftLint. SwiftFormat не брати разом зі swift-format. Periphery став комерційним, тож він лише optional.

### Cited Findings
Формат і лінт:
- Swift 6 (Xcode 16+) містить `swift-format` у toolchain; запуск `swift format`, шлях `xcrun --find swift-format`; є підкоманда `lint` — [swift-format README](https://github.com/swiftlang/swift-format)
- swift-format: остання версія 604.0.0 (2026-09-16), Apache-2.0, ~3.0k зірок — [releases](https://github.com/swiftlang/swift-format/releases/latest). У Xcode 27.3 `xcrun swift-format --version` = 6.4.4 (локальний замір).
- SwiftFormat (nicklockwood, репо тепер `swiftformat/SwiftFormat`): 0.64.8 (2026-12-06), MIT, ~9.0k зірок — [GitHub](https://github.com/swiftformat/SwiftFormat)
- SwiftLint: 0.65.1 (2026-08-21), MIT, ~19.8k зірок — [GitHub](https://github.com/realm/SwiftLint). Для SPM рекомендують плагіни з окремого репо `SimplyDanny/SwiftLintPlugins` (build tool і command plugin) — [SwiftLint README](https://github.com/realm/SwiftLint#build-tool-plugins)
- SwiftLint розрахований на валідний код: на некомпільованому результати, особливо з `--fix`, можуть бути плутаними — [SwiftLint README](https://github.com/realm/SwiftLint)

Компілятор:
- Локальний замір: `swift package init` (Swift 6.4) створює `// swift-tools-version: 6.4` і `.enableUpcomingFeature("ApproachableConcurrency")`.
- Локальний замір (шаблони Xcode 27.3 у `/Applications/Xcode.app/Contents/Developer/Library/Xcode/Templates/Project Templates/`): `Base/Base_ProjectSettings.xctemplate` має `SWIFT_VERSION = 5.0`, `SWIFT_APPROACHABLE_CONCURRENCY = YES`, `SWIFT_UPCOMING_FEATURE_MEMBER_IMPORT_VISIBILITY = YES`; `Base/App Base.xctemplate` має `SWIFT_DEFAULT_ACTOR_ISOLATION = MainActor`. Частина інших шаблонів містить `SWIFT_VERSION = 6.0`.

Мертвий код:
- Periphery перейшов з open source у комерційний продукт, старий репозиторій архівований — [README](https://github.com/peripheryapp/periphery); остання відкрита версія 3.8.0 (2026-07-25), MIT.
- Нова версія зараз у відкритій beta з безкоштовною ліцензією; дрібні indie/hobby та open-source проєкти обіцяно лишити безкоштовними; цін і дати кінця beta немає — [periphery.pro](https://periphery.pro/a-new-chapter)

Дублікати:
- jscpd 5.4.4 (2026-12-17), MIT; підтримує Swift, зокрема порівняння цілих функцій (`--similarity`) — [jscpd README](https://github.com/kucherenko/jscpd)

Тести:
- Snapshot: `pointfreeco/swift-snapshot-testing` 1.19.7 (2026-10-21), MIT, ~4.4k зірок, працює і зі Swift Testing; знімки треба порівнювати на тому самому симуляторі, на якому зроблено еталон — [GitHub](https://github.com/pointfreeco/swift-snapshot-testing)
- Apple має skill `modernize-tests` / `test-modernizer` для міграції XCTest → Swift Testing — [SwiftLee](https://www.avanderlee.com/ai-development/using-xcode-27s-agent-skills-in-claude-codex-and-cursor/)

Аудит залежностей:
- OSV-Scanner увімкнув плагін `swift/packageresolved` за замовчуванням ([PR #2801](https://github.com/google/osv-scanner/pull/2801), [CHANGELOG](https://github.com/google/osv-scanner/blob/main/CHANGELOG.md)); остання версія v2.8.1 (2026-12-22). Увага: у таблиці [supported lockfiles](https://github.com/google/osv-scanner/blob/main/docs/supported_languages_and_lockfiles.md) Swift ще не згаданий.
- У GitHub Advisory Database є екосистема `swift` (щонайменше 68 записів, найновіший 2026-12-12) — [API](https://api.github.com/advisories?ecosystem=swift&per_page=100)
- Dependabot підтримує `swift` (v5, v6); приватні Swift registries і недекларативні маніфести не підтримуються — [GitHub docs](https://docs.github.com/en/code-security/dependabot/ecosystems-supported-by-dependabot/supported-ecosystems-and-repositories)

Секрети:
- gitleaks v8.30.1 (2026-03-21), MIT, ~32k зірок; не залежить від мови — [GitHub](https://github.com/gitleaks/gitleaks)

Релізи і CI:
- fastlane 2.243.0 (2026-12-11), MIT, ~42.7k зірок — [GitHub](https://github.com/fastlane/fastlane)
- GitHub Actions macOS: стандартний раннер $0.062/хв, 12-core $0.077, M2 Pro 5-core $0.102 — [runner pricing](https://docs.github.com/en/billing/reference/actions-runner-pricing)
- Стандартні раннери в публічних репо безкоштовні; включено на місяць $12 (Free) / $18 (Pro) — [billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions). Отже Free ≈ 193 хв macOS для приватного репо (мій розрахунок).
- Xcode Cloud: 25 compute-годин на місяць входять в Apple Developer Program; 100 год $49.99, 250 год $99.99, 1000 год $399.99 — [Xcode Cloud](https://developer.apple.com/xcode-cloud/)
- `xcbeautify` 3.2.1 (MIT) і `xcsift` v1.7.7 (MIT, 2026-12-22) стискають вивід xcodebuild; xcsift орієнтований на агентів — [xcbeautify](https://github.com/cpisciotta/xcbeautify), [xcsift](https://github.com/ldomaradzki/xcsift)

### Inferences
- swift-format проти SwiftFormat: другий має більше правил, але перший уже є на кожній машині з Xcode і в CI. Для харнесу за замовчуванням swift-format; SwiftFormat лишати, якщо проєкт уже має `.swiftformat`.
- SwiftLint вмикати без стилістичних правил, що перетинаються з форматером; для «старого» коду корисний baseline.
- Strictness: для нових проєктів правило «Swift 6 language mode» (шаблон Xcode досі дає 5.0 для застосунків), MainActor default isolation для app-таргета, для бібліотек `nonisolated`; warnings as errors у CI. Перехід наявного проєкту на Swift 6 mode робити поступово, не силоміць через харнес.
- Тести: Swift Testing для unit, XCTest лише для XCUITest і performance.
- Релізи: для харнесу достатньо наявного модуля `releases` (версія + CHANGELOG + тег), плюс проставити `MARKETING_VERSION`; fastlane або Xcode Cloud для TestFlight зробити окремим optional-кроком.
- CI: macOS приблизно в рази дорожчий за Linux, тож у CI ганяти SPM-тести та один `xcodebuild test` на PR/push, з кешем SPM; lint можна окремою Linux-джобою (SwiftLint і swift-format мають Linux-збірки, перевірити при реалізації).

### Gaps
- Не перевірено: чи працює Periphery beta з Xcode 27.3 і як саме ставиться (brew/бінарник).
- Ціни Linux-раннера не брав.
- `swiftlint analyze` (потребує compiler log) та baseline окремо за документацією не перевіряв.
- Актуальні вимоги App Store (мінімальний SDK тощо) не досліджував.

## Які перевірки достатньо швидкі для hooks; SPM проти Xcode

### Takeaway
Після edit: лише `swift-format` + SwiftLint по файлу (десятки мілісекунд для формату). Stop: для SPM `swift build`/`swift test` (секунди після першого прогрівання); для Xcode-проєкту лише інкрементальний build, а UI-тести тільки pre-push/CI.

### Cited Findings
- Локальний замір на порожньому пакеті: `xcrun swift-format lint --strict a.swift` 0.05 с; `swift build` холодний 18.3 с, повторний 2.2 с; `swift test` 8.2 с, повторний 2.5 с. На реальному проєкті буде більше.
- SourceKit-LSP входить у Xcode/toolchain; глобальний індекс і модулі не оновлюються у фоні без build (або experimental background indexing) — [sourcekit-lsp README](https://github.com/swiftlang/sourcekit-lsp)
- SourceKit-LSP не підтримує Xcode-проєкти напряму; міст — `xcode-build-server` (BSP), MIT, ~1.0k зірок, `brew install xcode-build-server` — [GitHub](https://github.com/SolaWing/xcode-build-server)

### Inferences
- Stop-hook для SPM: `swift build --build-tests` + `swift test` (SwiftPM сам інкрементальний). Аналог `turnScript` для «лише зачеплених тестів» у SwiftPM немає з коробки; `--filter` по модулю можна зробити власним скриптом.
- Stop-hook для Xcode: `xcodebuild build-for-testing` зі сталим `-derivedDataPath`, конкретним `-destination` і компактним виводом (`-quiet`, xcsift або xcbeautify); unit-тести (`-only-testing:`) лише якщо вкладаються в прийнятний час. Друга паралельна збірка в той самий DerivedData конфліктує, тож потрібне чекання, як у харнесі вже зроблено для e2e.
- Порада по архітектурі: виносити логіку в локальні SPM-пакети, тоді hooks тестують їх без симулятора.
- Periphery, XCUITest, snapshot і повний `xcodebuild test` — pre-push або CI.

### Gaps
- Часу `xcodebuild` для реального app-проєкту не міряв; SwiftLint локально не встановлений, тож його швидкість не заміряна.

## Claude Code plugins, skills і MCP

### Takeaway
Головна знахідка: в офіційному маркетплейсі Anthropic є плагін `xcode` від Apple, плюс `swift-lsp`. Зі сторонніх: skills Пола Хадсона (twostraws) мають чисті аудити, а MCP-сервер XcodeBuildMCP перейменований на MobileBuildMCP.

### Cited Findings
Офіційне:
- `xcode@claude-plugins-official`, автор Apple Inc.: build/run/test, рендер SwiftUI previews, симулятори й пристрої, логи й діагностика, пошук у документації Apple; source типу `command`: `xcrun agent plugin path --plugin-format claude`, `mode: link` — [marketplace.json](https://github.com/anthropics/claude-plugins-official/blob/main/.claude-plugin/marketplace.json)
- `command`-source: команда запускається при install/update і ще раз кожну сесію; `claude plugin install` просить прийняти команду (у скрипті `--yes`); адміністратори можуть вимкнути (`disableCommandPluginSources`); `link` не працює на Windows — [marketplace reference](https://code.claude.com/docs/en/plugins/marketplace-reference), [install](https://code.claude.com/docs/en/plugins/install)
- Project scope (`enabledPlugins`) вмикає плагін, але не завантажує: кожен клон запускає `claude plugin install <name>@<marketplace> --scope project` — [install](https://code.claude.com/docs/en/plugins/install)
- `swift-lsp@claude-plugins-official`: запускає `sourcekit-lsp` для `.swift` — [README](https://github.com/anthropics/claude-plugins-official/tree/main/plugins/swift-lsp)
- Xcode MCP: увімкнути Settings > Intelligence > «Allow External Agents to Use Xcode Tools», тоді `claude mcp add --transport stdio xcode -- xcrun mcpbridge`; проєкт має бути відкритий в Xcode — [Apple docs](https://developer.apple.com/documentation/xcode/giving-external-agents-access-to-xcode)
- `xcrun agent skills export` віддає вбудовані skills Xcode для інших агентів — [Apple docs](https://developer.apple.com/documentation/xcode/extending-and-customizing-agents). Опції: `--output-dir`, `--replace-existing` (локальний `--help`).
- Неофіційне дзеркало `artemnovichkov/xcode-skills` (99 зірок, без ліцензії) містить 21 skill: `swiftui-specialist`, `swiftui-whats-new-27`, `modernize-tests`, `audit-xcode-security-settings`, `device-interaction`, `localization`, `foundation-models-specialist`, accessibility, App Intents, Siri тощо; `device-interaction`, `localization`, `translation*` потребують mcpbridge — [GitHub](https://github.com/artemnovichkov/xcode-skills). Інше дзеркало `superagents-lab/xcode27-skills` (382 зірки, без ліцензії, останній push 2026-06-09) застаріле — [GitHub](https://github.com/superagents-lab/xcode27-skills)

Сторонні skills (встановлення зі skills.sh; аудити з `https://add-skill.vercel.sh/audit` = ath / socket / snyk):

| Skill | Встановлень | Репо: зірки, ліцензія, останній push | Аудити |
|---|---|---|---|
| `twostraws/swiftui-agent-skill` `swiftui-pro` | 43.5k | 6.8k, MIT, 2026-10-26 | safe/safe/low |
| `avdlee/swiftui-agent-skill` `swiftui-expert-skill` | 39.3k | 4.0k, MIT, 2026-12-14 (5.3.1) | safe/safe/low |
| `avdlee/swift-concurrency-agent-skill` `swift-concurrency` | 19.0k | 1.7k, MIT, 2026-12-14 (2.4.0) | safe/safe/**critical** (snyk) |
| `twostraws/swift-concurrency-agent-skill` `swift-concurrency-pro` | 15.1k | 617, MIT, 2026-05-17 | safe/safe/low |
| `twostraws/swift-testing-agent-skill` `swift-testing-pro` | 12.1k | 492, MIT, 2026-05-17 | safe/safe/low |
| `avdlee/swift-testing-agent-skill` `swift-testing-expert` | 6.2k | 485, MIT, 2026-09-14 | safe/safe/low |
| `twostraws/swiftdata-agent-skill` `swiftdata-pro` | 11.0k | не перевіряв | safe/safe/low |

Джерела: [skills.sh](https://skills.sh), репозиторії [twostraws/SwiftUI-Agent-Skill](https://github.com/twostraws/SwiftUI-Agent-Skill), [AvdLee/SwiftUI-Agent-Skill](https://github.com/AvdLee/SwiftUI-Agent-Skill), [AvdLee/Swift-Concurrency-Agent-Skill](https://github.com/AvdLee/Swift-Concurrency-Agent-Skill).
- `swiftui-pro` розрахований на iOS 26+ і Swift 6.4+ — [README](https://github.com/twostraws/SwiftUI-Agent-Skill)
- Каталог `twostraws/Swift-Agent-Skills` (3.2k зірок) попереджає читати чужі skills перед встановленням — [GitHub](https://github.com/twostraws/Swift-Agent-Skills)
- `Dimillian/Skills` (4.1k, MIT) не оновлювався з 2026-03-29 — [GitHub](https://github.com/Dimillian/Skills)
- `CharlesWiltgen/Axiom` (1.3k, MIT, push 2026-12-24) — великий набір iOS skills — [GitHub](https://github.com/CharlesWiltgen/Axiom)

MCP:
- MobileBuildMCP (колишній XcodeBuildMCP, `getsentry/MobileBuildMCP`): v2.7.1 (2026-09-23), MIT, ~6.7k зірок; macOS 14.5+, Xcode 16+, Node 18+; `brew install mobilebuildmcp` або `npx -y mobilebuildmcp@latest mcp`; є власні skills (`mobilebuildmcp init`) — [README](https://github.com/getsentry/MobileBuildMCP)
- Інструменти: workflow `simulator` (build/test/run, `screenshot`, `snapshot_ui`, coverage; увімкнений за замовчуванням), `ui-automation` (tap, swipe, type — вмикається через `MOBILEBUILDMCP_ENABLED_WORKFLOWS`), `swift-package`, `device`, `debugging`, `xcode-ide` — [manifests](https://github.com/getsentry/MobileBuildMCP/tree/main/manifests/workflows), [env vars](https://github.com/getsentry/xcodebuildmcp.com/blob/main/app/docs/_content/env-vars.mdx)
- Телеметрія Sentry лише про власні збої; вимкнення `MOBILEBUILDMCP_SENTRY_DISABLED=true` — [privacy](https://github.com/getsentry/xcodebuildmcp.com/blob/main/app/docs/_content/privacy.mdx). Сервер вимикає перевірку макросів (skip macro validation) при build — [README](https://github.com/getsentry/MobileBuildMCP)
- `joshuayoes/ios-simulator-mcp` v2.2.1, MIT, 2.2k зірок; мав command injection (medium, 2025-06-25, GHSA-6f6r-m9pv-67jw) — [advisories](https://github.com/joshuayoes/ios-simulator-mcp/security/advisories)
- `mobile-next/mobile-mcp` 1.0.24, Apache-2.0, 11.6k зірок (iOS і Android); телеметрія PostHog/Scarf увімкнена за замовчуванням (`DO_NOT_TRACK=1`); кілька high advisories 2026 року (path traversal, доступ з мережі без автентифікації в HTTP-режимі, довільні Android intents) — [advisories](https://github.com/mobile-next/mobile-mcp/security/advisories)

### Inferences
- Набір за замовчуванням: Apple `xcode` plugin (перший вибір), `swiftui-pro`, `swift-concurrency-pro`, `swift-testing-pro`, `swiftdata-pro` (`when` = SwiftData імпортовано). Один skill на тему, бо дублі коштують контексту.
- AvdLee `swift-concurrency` чинна перевірка харнесу (аудит на skills.sh) заблокує через snyk critical без запису `accepted`.
- Skills Apple не вендорити і не брати з дзеркал (немає ліцензії): або плагін Apple, або `xcrun agent skills export` на машині користувача.
- MobileBuildMCP потрібен як fallback (без відкритого Xcode, CI-подібні сесії); не ставити обидва MCP одразу. MCP, з яким агент працює без GUI, краще відповідає вимозі не забирати фокус.
- `swift-lsp` для чистого SPM працює одразу; для Xcode-проєкту треба `xcode-build-server`.

### Gaps
- Вміст плагіна Apple (які skills/MCP, чи потрібен запущений Xcode) не перевірений: команду `plugin path` я не запускав, щоб не писати поза scratchpad. `xcrun mcpbridge run-agent --dry-run claude` впав з «Could not find 'claude' binary».
- Мінімальна версія Claude Code для `command`-source у документації не знайдена.
- Умови ліцензії на експортовані Apple skills не знайдені.
- Чи відкриває Xcode MCP / плагін Apple вікна, що забирають фокус, не перевірено.

## Перевірка UI агентом на симуляторі

### Takeaway
Аналог браузерної перевірки є: збірка, запуск у симуляторі, `screenshot` + дерево UI (`snapshot_ui`), натискання; мінімальний варіант без MCP — `xcrun simctl io booted screenshot`.

### Cited Findings
- `xcrun simctl io <device> screenshot <file>` зберігає PNG (локальний `xcrun simctl io help`).
- MobileBuildMCP: `build_run_sim`, `screenshot`, `snapshot_ui`, `wait_for_ui`, `tap`, `swipe`, `type_text`, `record_sim_video` — [manifests](https://github.com/getsentry/MobileBuildMCP/tree/main/manifests/workflows)
- Apple `device-interaction` skill перевіряє поведінку через скріншоти, ієрархію UI і touch, але покладається на інструменти агента Xcode 27 — [SwiftLee](https://www.avanderlee.com/ai-development/using-xcode-27s-agent-skills-in-claude-codex-and-cursor/); дзеркало каже, що достатньо mcpbridge — [xcode-skills](https://github.com/artemnovichkov/xcode-skills) (джерела розходяться)
- Плагін Apple заявляє рендер SwiftUI previews і керування симуляторами — [marketplace.json](https://github.com/anthropics/claude-plugins-official/blob/main/.claude-plugin/marketplace.json)

### Inferences
- `ui-check` харнесу переноситься майже напряму: `ui` стека = `*.swift` з `import SwiftUI`/`UIKit`, `*.xcassets`, `*.xcstrings`; скріншоти light/dark через `xcrun simctl ui <device> appearance dark`, плюс великий Dynamic Type.
- Симулятор можна завантажити через `simctl boot` без відкриття Simulator.app, що відповідає правилу про GUI (перевірити на практиці).
- Для доступності на кшталт axe: XCUITest `performAccessibilityAudit()` (відома API Apple, у цьому дослідженні не перевірена).

### Gaps
- Наскрізний прогін (boot → install → screenshot) не виконував.

## Вміст rules і бібліотеки під кожну задачу

### Takeaway
Rules мають бути короткі: вибір серед можливостей skills, те, чого skills не покривають (`pbxproj`, підписи, секрети, команди build), і те, що перевіряють hooks. Бібліотеки за замовчуванням — переважно системні фреймворки Apple.

### Cited Findings
- Правило харнесу не повторює сторонній skill — [CLAUDE.md плагіна](/Users/dvasyliev/Projects/plugins/claude-plugins-dev/plugins/codebase-harness/CLAUDE.md)
- Кандидати (версія, дата, ліцензія MIT, зірки): TCA 1.27.1, 2026-12-21, 15.1k — [GitHub](https://github.com/pointfreeco/swift-composable-architecture); GRDB v7.12.1, 2026-11-30, 8.8k — [GitHub](https://github.com/groue/GRDB.swift); swift-dependencies 1.17.2, 2026-10-30, 2.2k — [GitHub](https://github.com/pointfreeco/swift-dependencies); Factory 3.7.1, 2026-12-16, 2.9k — [GitHub](https://github.com/hmlongco/Factory); Nuke 14.0.2, 2026-12-21, 8.7k — [GitHub](https://github.com/kean/Nuke)
- `nalexn/clean-architecture-swiftui` (6.6k) не оновлювався з 2025-07-14 — [GitHub](https://github.com/nalexn/clean-architecture-swiftui)

### Inferences
Кандидати в rules (`paths: **/*.swift`, `Package.swift`):
- Не редагувати `project.pbxproj` вручну; нові файли класти в synchronized folders, налаштування тримати в `.xcconfig` (перевірити підхід при реалізації). Guard-hook міг би блокувати edit `pbxproj`.
- Команди build/test лише через скрипти харнесу; фіксований `-destination` і `-derivedDataPath`; не стирати DerivedData без причини.
- Не чіпати підписи, provisioning, entitlements без прохання; `*.p8`, `*.p12`, `*.mobileprovision`, `GoogleService-Info.plist`/ключі — у guard і `.gitignore`; токени в Keychain, не в `UserDefaults`.
- Мовний режим Swift 6; не «лікувати» помилки concurrency через `@unchecked Sendable` / `nonisolated(unsafe)` без пояснення (це можна ловити custom rule SwiftLint).
- Нові залежності тільки через SPM, `Package.resolved` у git.
- Рядки інтерфейсу в String Catalog; Privacy manifest при додаванні відповідних API.

Бібліотеки (пропозиція, це моя оцінка, не цитата):

| Задача | За замовчуванням | Альтернатива |
|---|---|---|
| Архітектура SwiftUI | звичайний SwiftUI + `@Observable` моделі, логіка в SPM-пакетах | TCA, якщо проєкт уже на ньому |
| Навігація | `NavigationStack` + типізовані route | TCA navigation |
| Збереження | SwiftData; для складних запитів і міграцій GRDB | Core Data в наявному коді |
| Мережа | `URLSession` + async/await + `Codable` | swift-openapi-generator за наявної OpenAPI-схеми (не перевіряв версію) |
| DI | ініціалізатори та `Environment` | swift-dependencies або Factory |
| Зображення | `AsyncImage` | Nuke, якщо потрібен кеш і обробка |
| Тести | Swift Testing; XCUITest для UI | swift-snapshot-testing |

### Gaps
- Порівняльних первинних джерел про «найкращу» архітектуру немає; вибір суб'єктивний і має питатися через `/codebase-harness:libraries`.
- Репозиторій «iOS Android», про який згадував користувач, до мого завдання не входив і не переглядався.

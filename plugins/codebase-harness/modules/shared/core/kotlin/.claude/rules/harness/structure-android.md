---
paths:
  - "**/*.kt"
  - "**/*.kts"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Structure in Android

How `structure.md` applies to an Android app in Kotlin. Paths below start at the app's root package; with several Gradle modules, the same names are modules (`:feature:<feature>`, `:core:<topic>`).

## Units and shared code

- **Units** are features, a screen or a flow of screens: `feature/<feature>/`, holding its composables, its `ViewModel` and its UI state.
- **Units import each other:** no. Shared code moves at its second user.
- **Moving between features:** the composition root owns the navigation. Pass an id, never an object; the next screen loads the data itself. With Gradle modules, a feature may depend on another's `api` module that holds only navigation keys.
- **Shared place:** `core/`, with topic packages.
- **Generic topic:** `core/ui/` for composables and the theme, with no app data. Files are named by what they do (`DateFormatting.kt`), never `Utils.kt`.
- **Data:** repositories, databases and network clients go in `core/data/<topic>/`, even when one feature uses them. A repository is the only entry: a `ViewModel` or a composable never calls a DAO, a data store or an HTTP client.
- **Composition root:** the `Application` class, the single activity and the dependency injection setup. Classes get what they need through the constructor.

## Gradle modules

- **When:** one `:app` module until builds are slow, a second app needs the code, or teams get in each other's way.
- **Directions:** `:app` depends on features, features on `:core`, never the other way.
- **Public entry:** what is not `internal` or `private`; data sources are `internal`. Declare dependencies with `implementation`; `api` only when the type is in the module's own public functions.
- **No Android code inside:** make it a plain Kotlin module.
- **Build settings** that several modules repeat go in a convention plugin.

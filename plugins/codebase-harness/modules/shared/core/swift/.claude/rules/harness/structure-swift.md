---
paths:
  - "**/*.swift"
  - "**/project.yml"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Structure in Swift

How `structure.md` applies to an iOS app or a Swift package. In an app, paths below start at the app target's folder; in a package, at `Sources/<Target>/`.

## Units and shared code

- **Units** are features, a screen or a flow of screens: `Features/<Feature>/`, holding its views, its models and its other code. In a package without screens, they are domains.
- **Units import each other:** no. One target has no imports between its files, so the compiler does not check this: a feature never names a type from another feature's folder. Shared code moves at its second user.
- **Moving between features:** a feature reports what happened (a closure, a route value), and the composition root opens the next one.
- **Shared place:** `Shared/`, with topic subfolders.
- **Generic topic:** `Shared/UI/` for views and styles with no app data. An extension goes in a file named after what it adds (`Date+Relative.swift`), never `Extensions.swift` or `Utils.swift`.
- **Data and services:** network, storage and system service clients go in `Shared/<Service>/`, even when one feature uses them.
- **Composition root:** the `@main` type builds the clients and passes them to the features. A feature does not create a client or reach for a singleton.

## Targets and packages

- **Extension or second app:** code it shares with the app goes in a local package, not in files added to both targets.
- **Local package:** also when Growing in `structure.md` says so: `Packages/<Name>/`, its code in `Sources/<Target>/` and its tests in `Tests/<Target>Tests/`.
- **Public entry:** a target's `public` declarations, and only what another package or the app uses. Between targets of one package, use `package`.
- **Folders on disk** match the ones in Xcode.

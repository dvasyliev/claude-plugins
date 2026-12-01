# Ideas

Changes worth making later. Not planned yet.

## GitLab

`ci` and `dependency-updates` write GitHub files only (`.github/workflows/ci.yml`, `.github/dependabot.yml`). For GitLab:

- A `host` answer in setup (GitHub or GitLab), taken from the `origin` URL; GitHub for projects that have none.
- The two modules get `github/` and `gitlab/` file folders, picked by `host` like `<stack>/` is picked by the stack.
- `ci` on GitLab: `.gitlab-ci.yml` with the same steps (packages, then `.claude/hooks/check-all.sh --force`).
- `dependency-updates` on GitLab: Renovate (`renovate.json`), which also runs on GitHub; Dependabot is GitHub only.
- Module names stay, so projects need no rename.

## Publishing packages

`releases` tags `vX.Y.Z` and stops there. A package still gets published by hand. Add a workflow that runs on the `v*` tag and publishes to npm or PyPI with trusted publishing (OIDC), so no token is stored in the repository. Offered with `releases`, by stack: npm for `js`, PyPI for `python`.

## Release button

`releases` releases on a push of the default branch, which suits work committed straight to it. With pull requests, offer a workflow with a `workflow_dispatch` button that runs the release script on the default branch and pushes the release commit and tag.

## Monorepos

`releases` keeps one version and one tag for the repository. A monorepo needs one tag per package (`<package>-vX.Y.Z`), each counting only the commits that touch its folder, as the repository's own `scripts/release.mjs` does.

## Boundary check on React

Next.js gets folder boundaries from `eslint-plugin-boundaries`, but React (Vite) has none, with `oxlint` or `eslint`. Offer `dependency-cruiser` on the pages and units of a React app (pages import units only through their public entry, units never import pages), as it already does on Node.

## Electron: boundary check

Offer `dependency-cruiser` on `desktop/`: the window imports only through the preload's bridge and `shared/`, main never imports the window, and units keep their public entries. For now the `electron-oxlint` import restrictions and `tsc -b` cover the process boundaries.

## Electron: end-to-end tests

An `electron-e2e` module that builds the packaged app and drives it (Playwright's Electron support or the `electron` skill) before a push, as `playwright` does for a web app.

## Electron: pnpm

`electron` refuses pnpm projects, since the `desktop` workspace is set up for npm. Support `pnpm-workspace.yaml`, `pnpm -F desktop` and pnpm's way of installing Electron's binary.

## Electron: wrap a root frontend

The window is its own React UI in `desktop/src/renderer/`. Let a project that already has a React or Next.js frontend at the root use it as the window instead of a second one.

## Electron: Windows and Linux packaging

`app:dist` builds for the current platform; the configs have the macOS target only. Add the Windows and Linux targets and the CI that builds them.

## Electron: signing and notarization

Builds are ad-hoc signed. Add a Developer ID, notarization and the secrets they need to the release, as the `electron` rule asks for before distributing.

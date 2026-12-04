---
paths:
  - "app/**"
  - "components/**"
  - "lib/**"
  - "src/**"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Structure in Next.js

How `structure.md` applies to a Next.js App Router project: its units are routes.

## Next.js docs

Next.js ships its docs in `node_modules/next/dist/docs/01-app/`; with an older version that has none, use nextjs.org/docs. They explain how folders and special files work; this rule only says which of their options this project uses. Read the section named below before doing what it covers. Find a file by name and a section by its heading, because paths carry number prefixes.

Sections of `project-structure`:

- Where project files go: "Store project files outside of app" and "Split project files by feature or route". `app/` holds only routes; shared code sits next to it (see "Layout" below).
- Files inside a route: "Colocation" and "Private folders".
- A special file: "Routing Files" and "Component hierarchy", then the file with its name in the `file-conventions` folder (`global-error` is in `error`, `global-not-found` in `not-found`). The app always has `not-found`, `error` and `global-error` at the root, in its own language; below a layout that must stay on screen, add `error` and `not-found` too.
- Grouping routes: "Route groups", then `route-groups`. Add a group only when some routes need their own layout or skeleton ("Opting specific segments into a layout", "Opting for loading skeletons on a specific route"), and keep one root layout.
- A slot, or a modal with its own address: "Parallel and Intercepted Routes", then `parallel-routes` and `intercepting-routes`.
- Icons, share images, robots and sitemaps: "Metadata file conventions".

## Layout

The code sits in one of two layouts; the harness tells them apart by whether `src/app/` exists:

- **At the root:** `app/` for routes, `components/` for shared components, `lib/` for other shared code.
- **In `src/`:** the same folders inside `src/` (`src/app/`, `src/components/`, `src/lib/`), with the config files at the root.

Below, `components/` and `lib/` mean the project's own, at the root or in `src/`. Files for the whole app that are not code (message files, say) sit at the root. An older project may keep its shared components in `app/components/`; leave them there until the user asks to move them, and add new ones in the same place.

## Where a file goes

A route's subroutes count as that route, except for `/`: its own files go in a `home` topic of `components/`. Routes never import each other (with `eslint`, the boundaries config enforces it), so shared code moves at its second consumer.

- **One route uses it:** keep it in that route, next to its `page.tsx`: components in a `_components` folder, other code (helpers, server actions) in a `_lib` folder, even for one file. Besides these two, a route folder holds only special files, subroutes, `@slot` and `(group)` folders, and tests.
- **Two or more routes use it:** components go to a topic subfolder of `components/`, other code to `lib/`. The generic topic is `components/ui/`.
- **Data fetching, external APIs and shared types** go in `lib/`, even for one route, split into topic subfolders once it grows. A hook that calls the app's own API routes from the browser, or such a call inside a component, is component code and goes where those components go; a plain module of such calls is other code.

Before adding a component, search the shared folder for one that already does it.

## Folders

- A route's `_components` and `_lib` and the topics of `components/` are folders even for a single file.
- Route segments (`app/<route>/[id]`) and `src/` do not count towards the nesting limit, since the URL sets them.
- Next.js still reads special file names in a folder inside `app/` without the `_` prefix (an older `app/components/`): never name a file there after a convention in "Routing Files" or "Metadata file conventions" (`page.tsx`, `error.tsx`, `icon.tsx`).

## New routes

After adding a `page`, `layout` or `route` file, run the `typecheck` script before going on: it regenerates the route types (`PageProps<"/path">`, `LayoutProps`, `RouteContext`). Until then they do not exist for the new route, and the edit hook's lint reports each use as an unsafe `error` type.

## Tests and imports

- A test sits next to its file and moves with it.
- Import shared code through the project's path alias (such as `@/`); use `./` only for the same folder or a folder inside it.

## Entry

The framework is the entry: there is no composition-root file. Each client in `lib/` reads its own settings, server-only, and routes call the clients.

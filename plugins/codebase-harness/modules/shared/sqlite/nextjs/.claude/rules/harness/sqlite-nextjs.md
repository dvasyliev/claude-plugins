---
paths:
  - "app/**"
  - "components/**"
  - "lib/**"
  - "src/**"
  - "scripts/**"
  - "next.config.*"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# SQLite in Next.js

`.claude/rules/harness/sqlite-node.md` holds the SQLite rules; these are what Next.js adds.

- **Server only:** the connection factory and every module that queries the database start with `import "server-only"`, so a client component that imports one fails the build. They run in the Node.js runtime: a route or page that reaches them never sets `export const runtime = "edge"`, and `middleware.ts` / `proxy.ts` never imports them.
- **One connection in development:** hot reload runs the module again on each edit. The factory keeps its connection on `globalThis` (`globalThis.__db ??= open()`), so development does not pile up open connections; production opens it once per server process.
- **Not at build time:** nothing opens the database while `next build` runs. A page that reads it renders on request (it reads the request, or sets `export const dynamic = "force-dynamic"`), so the build never needs the file.
- **Migrations before start:** a script in `package.json` runs the migrations before `next start` (`"start": "node --conditions=react-server scripts/migrate.mjs && next start"`), never inside a request or a page render. Without that condition, plain Node throws on the factory's `import "server-only"`.
- **Hosting:** a database file needs one long-running server with a disk that survives deploys (a VPS, a container with a volume). It does not work on serverless hosting, where each instance has its own short-lived disk.
- **With `better-sqlite3`:** it is a native package, which Next.js keeps out of the server bundle on its own (it is on the built-in `serverExternalPackages` list). Its binary is built for the machine that installed it: with `output: "standalone"`, the build that is deployed runs on the server's platform (or in the same container image), not on a developer's machine.

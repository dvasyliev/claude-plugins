---
paths:
  - "**/*.{js,mjs,cjs,ts,mts,cts}"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Security in a Node.js server

For an HTTP server (Express, Fastify). A bot or a command-line tool skips these.

- **Headers, limits, CORS:** `helmet` (`@fastify/helmet`), a rate limit on sign-in, sign-up and other costly routes, and CORS with the list of origins the app is served from, never `*` or `origin: true` (which nodejs-backend-patterns shows for Fastify).
- **Behind a proxy** (a load balancer, a host like Render or Fly): set `app.set("trust proxy", <number of proxies>)` (Fastify: `trustProxy`), so `req.ip` is the user's address and the rate limit counts per user. Never `true`, and leave it off without a proxy: a client could then fake its address with `X-Forwarded-For`.
- **Input:** every route validates its body, query and params with the project's validation library before using them.
- **Errors:** a response never carries a stack trace or a database's or service's raw error. Log it and answer with a short message.

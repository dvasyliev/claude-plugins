---
paths:
  - "app/**"
  - "components/**"
  - "lib/**"
  - "src/**"
  - "middleware.ts"
  - "proxy.ts"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Security in Next.js

The linter flags `eval`, raw HTML and `javascript:` links. These rules cover what it cannot see.

- **Data access:** reads and writes of the database, and calls that need a secret, go through modules in `lib/` that start with `import "server-only"`, so a client component that imports one fails the build. Each function checks that the current user may see or change what it touches, and returns only the fields its caller shows, never a whole row or a token.
- **Every entry checks:** a Server Action and a route handler are public endpoints. Each checks the session and the user's right to the data itself, and validates its input with the project's validation library (`server-auth-actions` in vercel-react-best-practices shows how). Middleware (`proxy.ts`) and a layout's check only redirect; they never stand in for it.
- **Secrets:** a `NEXT_PUBLIC_` variable is built into the browser code: never a key, token or password in one.
- **Raw HTML:** `dangerouslySetInnerHTML` only with HTML sanitized by DOMPurify, and the reason in the lint disable comment.

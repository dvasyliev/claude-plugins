---
paths:
  - "app/**"
  - "components/**"
  - "lib/**"
  - "src/**"
  - "middleware.ts"
  - "next.config.*"
  - "proxy.ts"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Security in Next.js

The linter flags `eval`, raw HTML and `javascript:` links. These rules cover what it cannot see.

- **Data access:** reads and writes of the database, and calls that need a secret, go through modules in `lib/` that start with `import "server-only"`, so a client component that imports one fails the build. Each function checks that the current user may see or change what it touches, and returns only the fields its caller shows, never a whole row or a token.
- **Every entry checks:** a Server Action and a route handler are public endpoints. Each checks the session and the user's right to the data itself, and validates its input with the project's validation library (`server-auth-actions` in vercel-react-best-practices shows how). Middleware (`proxy.ts`) and a layout's check only redirect; they never stand in for it.
- **Secrets:** a `NEXT_PUBLIC_` variable is built into the browser code: never a key, token or password in one.
- **Raw HTML:** `dangerouslySetInnerHTML` only with HTML sanitized by DOMPurify, and the reason in the lint disable comment.
- **Headers:** every response carries a `Content-Security-Policy` with `object-src 'none'`, `base-uri 'self'` and `frame-ancestors 'none'`, plus `X-Content-Type-Options: nosniff` and `Referrer-Policy: strict-origin-when-cross-origin`, set in `headers()` of `next.config`. A CSP with a nonce (made in `proxy.ts`) forces every page to render per request, so it fits only an app whose pages are dynamic anyway; otherwise use the policy without nonces from the Next.js CSP guide.
- **Cookies:** a session or auth cookie is set with `httpOnly: true`, `secure: true` and `sameSite: "lax"` (or `"strict"`), and holds only an id or a signed token, never user data.
- **Cross-site requests:** Next.js checks `Origin` for Server Actions only. A route handler that changes data under a cookie session compares `Origin` with the host itself. `serverActions.allowedOrigins` lists only a real proxy's host, never a wildcard for every host.
- **Uploads:** the server checks each file: a size limit, the type from its first bytes (never the name or the browser's `Content-Type`), a name the server makes, and storage outside `public/`; a file that is not an image the app re-encodes is served with `Content-Disposition: attachment`. `serverActions.bodySizeLimit` (1 MB by default) applies to every Server Action, so large files go straight to storage with a presigned upload URL instead of raising it.

---
paths:
  - "src/**"
  - "vite.config.*"
---

<!-- Written by the codebase-harness plugin. Change it with /codebase-harness:setup; edits here are merged on update. -->

# Security in React (Vite)

- **Secrets:** every `VITE_` variable is built into the code the browser downloads: never a key, token or password in one. A call that needs a secret goes through the app's server.
- **Dev server:** `server.allowedHosts` lists the host names in use (a tunnel's, say), never `true`. `server.host` stays off unless the app is opened from another device, and then only on a trusted network.
- **Raw HTML:** `dangerouslySetInnerHTML` only with HTML sanitized by DOMPurify, and a comment saying so.

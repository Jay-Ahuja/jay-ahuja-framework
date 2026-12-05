---
paths:
  - "backend/**/*"
  - "server/**/*"
  - "api/**/*"
  - "app/api/**/*"
---

<!-- /bootstrap-project adjusts these globs to the real layout. -->

Validate inputs at boundaries. Enforce authorization on the server, never just in the UI. Use parameterized queries or the ORM, never string-built SQL. Handle errors explicitly and return useful messages without leaking internals. Keep secrets in env vars and out of logs.

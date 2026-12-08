---
paths:
  - "backend/**/*"
  - "server/**/*"
  - "api/**/*"
  - "app/api/**/*"
---

<!-- /bootstrap-project adjusts these globs to the real layout. -->

A flag or timestamp on shared state needs three answers written down where it is declared: who sets it, who clears it, and what a second concurrent caller does. Give each a test for the concurrent case.

Validate inputs at boundaries. Enforce authorization on the server, never just in the UI. Use parameterized queries or the ORM, never string-built SQL. Handle errors explicitly and return useful messages without leaking internals. Keep secrets in env vars and out of logs.

---
paths:
  - "**/tests/**/*"
  - "**/test_*.py"
  - "**/*.test.*"
  - "**/*.spec.*"
  - "e2e/**/*"
  - "playwright.config.*"
---
Test observable behavior, failure paths and regressions. Keep tests deterministic; never weaken assertions to pass.

**Prove the test can fail.** For a bug fix or important logic, confirm the new test fails without the change (revert or break the line, run it, restore). A test that can't fail protects nothing.

**Browser (e2e) tests:**
- Use the project's runner (`npm run e2e`). It starts the server and gives each run a fresh database. Never start, kill or reuse servers by hand inside tests, and never delete a database a running server has open.
- Select like a user: `getByRole` / `getByLabel` with accessible names. Text inside inputs is a value, not text: assert with `toHaveValue`.
- Frameworks may keep hidden copies of previous pages in the DOM, and may render their own live regions (e.g. a route announcer with `role="alert"`). Scope locators to visible elements or to a container, and filter alerts by text.
- Wait on outcomes (`expect(...).toBeVisible()`, `toHaveURL`, `toHaveAttribute`), never on fixed sleeps.
- To test slow networks, delay inside the page (wrap `fetch` with `page.addInitScript`). Blocking work in a route handler can stall the test runner itself and produce fake timings.
- Seed data through `npm run db:seed` or a fixture that uses the app's own migrations, never hand-written SQL against a schema that may not exist yet.

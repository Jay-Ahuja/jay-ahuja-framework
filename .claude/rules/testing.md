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

**Test first.** For behaviour and bug fixes, write the test before the code and watch it fail for the right reason (red), then make it pass (green), then refactor. A test written after the code must be proven able to fail: break the key line, run it, restore it. A test that can't fail protects nothing.

**Failure paths are part of the slice.** A method with a `catch`, a guard clause or an error return is not finished until each of those branches has a test. Write them before the slice is committed, not after a review asks. When a new caller reuses existing code, test it with the state only that caller brings (data the original caller never saw, such as an existing record or a file already made). The happy path passing says nothing about what the code does when the thing it depends on is slow, unreachable, or answers late.

**A negative assertion against a fake proves only what the fake can do.** `expect(fake.calls).not.toContain("transition")` passes trivially when the fake has no transition method, and `not.toContain("secret")` passes when no secret was ever passed in. These cannot fail, so breaking a line will not expose them. For "we never do X", assert against something that could really do X: the real client interface, or the source itself.

**A guard needs a test that fails without it.** The same reasoning as an assertion that cannot fail, applied to the code: delete the early return, the flag check or the bounds check and run the suite. If nothing goes red, it is either dead code or a missing test, and both are worth knowing before someone trusts it.

**An e2e test must neither read real user state nor be disturbed by it.** Reading the developer's own config makes a suite that passes only on one machine; depending on a resource the real app holds (a global hotkey, a port, a lock) makes it fail for a reason the error never names. Inject the state, and when a genuinely global resource is unavailable, say so in the failure.

**A test's name is a promise.** Every behaviour named in the title ("read, then unread") must actually be exercised and asserted. Failing first only proves the test fails _now_. If the whole feature is missing, every test is red, including ones that would still pass with half the feature broken. For each behaviour, ask: "what one-line bug would slip past this test?" If the answer is easy, add the step or assertion that catches it.

**When the right result looks like nothing happened** ("still failed", "unchanged", "skipped"), make the starting state different from the expected end state first (a different error, a marker value). Otherwise an implementation that does nothing passes.

**Create test records with helpers in the seed module** (one per main entity, such as `addBook(db, …)`), in unit and e2e tests alike, not with inline `INSERT`s. When the app starts depending on a new field, only the helper has to change.

**Browser (e2e) tests:**

- Use the project's runner (`npm run e2e`). It starts the server and gives each run a fresh database. Never start, kill or reuse servers by hand inside tests, and never delete a database a running server has open.
- Select like a user: `getByRole` / `getByLabel` with accessible names. Text inside inputs is a value, not text: assert with `toHaveValue`.
- Frameworks may keep hidden copies of previous pages in the DOM, and may render their own live regions (e.g. a route announcer with `role="alert"`). Scope locators to visible elements or to a container, and filter alerts by text.
- Wait on outcomes (`expect(...).toBeVisible()`, `toHaveURL`, `toHaveAttribute`), never on fixed sleeps.
- To test slow networks, delay inside the page (wrap `fetch` with `page.addInitScript`). Blocking work in a route handler can stall the test runner itself and produce fake timings.
- **Every test starts from a known state.** Fixtures that reset state are automatic (`{ auto: true }`), so a test that doesn't ask for the database still gets a clean one. Check for order dependence with `npm run e2e -- --repeat-each=2`.
- Seed data through `npm run db:seed` or a fixture that uses the app's own migrations, never hand-written SQL against a schema that may not exist yet.

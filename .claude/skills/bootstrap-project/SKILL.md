---
name: bootstrap-project
description: Set up a new app from this template — scope, stack, scaffolding, unit + browser tests, seed data, commands, permissions, CI, and a verified fresh-clone check.
argument-hint: <app idea>
disable-model-invocation: true
---
Idea: $ARGUMENTS

1. **Interview** in one message, max ~6 questions: who it's for, the core thing it must do, must-haves for v1, non-goals, where it will run, anything already decided. Skip what's already clear.
2. **Stack.** Use the **Preferred default stack** in docs/architecture.md unless the idea clearly needs something else. If a piece can't be installed here (blocked download, missing tool), pick the closest alternative and record why in Decisions.
3. **Propose** in one message: requirements (goals, non-goals, acceptance criteria for v1), stack, folder structure, the first milestone as 3–6 `/build`-sized steps. **Wait for approval.**
4. **Scaffold** with the stack's official tooling, kept minimal.
   - Pin the runtime: `.nvmrc` (or equivalent), `engines` in package.json, and the same version in CI. Resolve dependency conflicts by matching versions to the pinned runtime, never with `--force` or `--legacy-peer-deps`.
   - **Framework docs:** if the scaffold ships AGENTS.md or bundled docs, read them now. Add each trap that affects this app to **Gotchas** in docs/architecture.md (e.g. caching defaults, renamed APIs, generated types).
5. **Testing setup:**
   - Unit tests with the stack's standard runner.
   - **Browser tests with Playwright** (`@playwright/test`): `playwright.config` uses `webServer` to build and start the app on a dedicated port with an env var pointing at a **fresh temporary database per run**, and `reuseExistingServer: false`. Add an `e2e/` folder with a smoke test (home page loads, one h1, no console errors) and a tiny helper for a test that needs a seeded database. Install browsers with `npx playwright install chromium`; if that download is blocked, use an installed Chrome (`channel: "chrome"`) and record it in Gotchas.
   - **Seed data:** `npm run db:seed` fills a database with realistic sample data **using the app's own migrations** (a script that imports the db module), so it works on a brand-new database.
6. **Wire up the workflow:**
   - Fill in the Commands section of CLAUDE.md with exact commands (including `e2e`, `db:seed`, and a single `check` that runs lint, typecheck and unit tests).
   - Add those commands to `allow` in .claude/settings.json (e.g. `"Bash(npm run e2e:*)"`, `"Bash(npm run db:seed:*)"`, `"Bash(npx playwright:*)"`).
   - Update the `paths:` globs in .claude/rules/ to match the real folder layout.
   - CI on pull requests: install, lint, typecheck, unit tests, build, then e2e with browsers installed.
   - Fill in docs/requirements.md and docs/architecture.md (including Gotchas and Assumptions). Set docs/progress.md to "scaffolded" with the first milestone as next steps.
7. **Verify from a fresh clone.** Commit, then `git clone` into a temp folder, run install and every command in the Commands section (check, build, e2e, seed). All must pass with **zero warnings**. Fix and repeat until a fresh clone is green, then delete the temp folder.

Report: what was set up, the commands, the fresh-clone results, the Gotchas found, and the first `/build` to run. Never invent results.

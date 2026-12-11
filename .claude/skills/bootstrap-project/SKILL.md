---
name: bootstrap-project
description: Set up a new app from this template — scope, stack, scaffolding, unit + browser tests, seed data, commands, permissions, CI, and a verified fresh-clone check.
argument-hint: <app idea>
disable-model-invocation: true
---

Idea: $ARGUMENTS

1. **Spec first.**
   - If an approved spec for this app is in `docs/specs/`, use it and skip the interview.
   - Otherwise, use the **`grilling`** skill in **`quick`** mode to write `docs/specs/01-<app>-v1.md`. It covers why and who, scope and non-goals, core flows, and acceptance, and plans tracer-bullet milestones.
   - Use `full` mode if the user asks for it or the app is complex (accounts, payments, several kinds of user).
2. **Stack.** Use the **Preferred default stack** in docs/architecture.md unless the idea clearly needs something else. If a piece can't be installed here (blocked download, missing tool), pick the closest alternative and record why in Decisions.
3. **Propose** in one message: the stack, the folder structure, and the spec's milestones as the first `/build` steps. The requirements are the spec, so just link to it. **Wait for approval.**
4. **Scaffold** with the stack's official tooling, kept minimal.
   - Pin the runtime: `.nvmrc` (or equivalent), `engines` in package.json, and the same version in CI. Resolve dependency conflicts by matching versions to the pinned runtime, never with `--force` or `--legacy-peer-deps`.
   - **Framework docs:** if the scaffold ships AGENTS.md or bundled docs, read them now. Add each trap that affects this app to **Gotchas** in docs/architecture.md (e.g. caching defaults, renamed APIs, generated types). For React, add: e2e runs a production build, so StrictMode's double mount never happens there; after changing effect cleanup around an imperative library, check it once on the dev server with no console errors.
5. **Testing setup.** Start from `docs/reference/e2e-nextjs-sqlite/` (a verified harness; its README says what to adapt). For another stack, keep the same guarantees and translate the code. **After copying, delete `docs/reference/e2e-nextjs-sqlite/` from the project:** its placeholder imports break typecheck. Keep `docs/reference/deploy-wizard.sh` for `/deploy`.
   - Unit tests with the stack's standard runner.
   - **Browser tests with Playwright** (`@playwright/test`): `playwright.config` uses `webServer` to build and start the app on a dedicated port with an env var pointing at a **fresh temporary database per run**, and `reuseExistingServer: false`. Add `e2e/fixtures.ts` with two **automatic** fixtures (`{ auto: true }`): one resets the database before every test and exposes it for seeding, the other fails any test whose page logs a console error. Add delete-the-temp-database cleanup in `globalTeardown`. Add a smoke test: the home page loads with one h1, and a test that shows the page reads live data (seed it, reload, see the change). Install browsers with `npx playwright install chromium`; if that download is blocked, use an installed Chrome (`channel: "chrome"`) and record it in Gotchas.
   - **Client-side database (e.g. a Vite SPA with IndexedDB):** the db fixture has to reach the data through test hooks the app installs on `window` (e.g. `window.__e2e`) in an e2e build. If those hooks are installed after a dynamic `import()`, they can arrive after `load`, and calling them straight after `page.goto` fails intermittently. Before every hook call, also after a test reloads the page, wait for them with `await page.waitForFunction(() => window.__e2e !== undefined, null, { timeout: 5_000 })`, and turn a timeout into an "is this an e2e build?" error.
   - **Prove the harness can fail:** temporarily break something the smoke test covers, confirm it goes red, then restore it.
   - **Formatting and pre-commit:** follow `docs/reference/pre-commit/README.md`.
     - Add Prettier with `format`, `format:check` and a `check` that includes `format:check`.
     - Add a `.githooks/pre-commit`, installed by the `prepare` script, that checks the formatting of staged files, then lint and types.
     - Add `docs/reference` to `.prettierignore`.
     - Run `npm run format` once.
   - **Seed data:** `npm run db:seed` fills a database with realistic sample data **using the app's own migrations** (a script that imports the db module), so it works on a brand-new database.
6. **Wire up the workflow:**
   - Record where the app came from at the top of CLAUDE.md: `Template: <template repo URL> v<contents of VERSION>`. Ask for the URL if the git remote doesn't show it. `/template-sync` and `/retro` use this line.
   - **Remove the template's own files**, listed under `templateOnly` in `template.json` (its README, contributor docs, template CI, template tests and checks, and `template.json` itself). Write a short README for the app instead: what it is, how to run it (the Commands), and "Built with <template URL>".
   - Fill in the Commands section of CLAUDE.md with exact commands (including `e2e`, `db:seed`, and a single `check` that runs lint, typecheck and unit tests).
   - Add those commands to `allow` in .claude/settings.json (e.g. `"Bash(npm run e2e:*)"`, `"Bash(npm run db:seed:*)"`, `"Bash(npx playwright:*)"`).
   - Update the `paths:` globs in .claude/rules/ to match the real folder layout.
   - CI on pull requests: install, lint, typecheck, unit tests, build, then e2e with browsers installed.
   - Fill in docs/requirements.md and docs/architecture.md (including Gotchas and Assumptions). Set docs/progress.md to "scaffolded" with the first milestone as next steps.
7. **Verify from a fresh clone.** Commit, then `git clone` into a temp folder, run install and every command in the Commands section (check, build, `e2e -- --repeat-each=2`, seed against a brand-new database file). Make sure no server is left running and no temp databases are left behind. All must pass with **zero warnings**. Fix and repeat until a fresh clone is green, then delete the temp folder.

Report: what was set up, the commands, the fresh-clone results, the Gotchas found, and the first `/build` to run. Never invent results.

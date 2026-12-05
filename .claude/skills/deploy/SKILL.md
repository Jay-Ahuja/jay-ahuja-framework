---
name: deploy
description: Take the app from local to a live URL — fix every Assumption that breaks in production, generate a step-by-step wizard for the account steps only the user can do, push with approval, and verify the live site with browser tests.
argument-hint: "[host — defaults to the stack's usual host, e.g. Vercel for Next.js]"
disable-model-invocation: true
---

Deploy to: $ARGUMENTS

## 1. Check readiness

- `git status` must be clean on main, and all checks and e2e must be green.
- Read **Assumptions** in docs/architecture.md. List every one that breaks in production: local files (SQLite on disk), the server's clock or time zone, missing auth or rate limiting, hard-coded URLs, dev-only settings.
- Choose the host: the argument, else the one in the preferred stack, else ask.
- Ask if `/polish` hasn't been run since the last UI milestone.

## 2. Plan (wait for approval)

In one message:

- each Assumption to fix, and how (e.g. "SQLite → hosted Postgres; migrations run on deploy")
- the environment variables production needs
- which steps are the user's: accounts, the database, secrets

If a fix is a real product decision (which database provider, how to store each user's time zone), use the **`grilling`** skill (`quick`) on just those questions. If the work is large, write it as a spec milestone.

## 3. Prepare the app

Work like `/build`: test-first, one fix at a time, a local commit for each, and the reviewer at the end.

- Fix each Assumption. Tests must still run against a local or test database; never production.
- `.env.example` lists every variable with a comment and **no real values**. The app fails fast at startup with a clear message when one is missing.
- **Live smoke tests:**
  - Tag the tests that are safe to run against production with `@live`: read-only or self-cleaning, with no seeding through the db fixture.
  - Make the Playwright config skip `webServer` when `E2E_BASE_URL` is set (see `docs/reference/e2e-nextjs-sqlite/playwright.config.ts`).
  - Confirm `E2E_BASE_URL=http://localhost:<port> npm run e2e -- --grep @live` passes against a locally started production build.
- Update the CLAUDE.md Commands: "Deploy: push to main (with approval)" and "Live smoke test: `E2E_BASE_URL=<url> npm run e2e -- --grep @live`".

## 4. Generate the wizard

- Create `scripts/deploy-wizard.sh` from `docs/reference/deploy-wizard.sh` (or this project's copy), adapted to the host and to the variables in `.env.example`.
- The wizard walks the user through what only they can do:
  - sign in
  - link the project
  - create the database
  - **type each secret straight into the host's CLI or dashboard**
  - connect Git so pushes deploy
- It checks each step before moving on, has a `--dry-run` mode, and never echoes secrets.
- Check it with `bash -n` and `shellcheck` (if installed), run `--dry-run`, and commit it.
- Tell the user to run `bash scripts/deploy-wizard.sh` **in their own terminal**, and to tell you when it's done. Never ask them to paste secrets into the chat.

## 5. Ship

- Ask for approval, then push main (or deploy with the host's CLI, if Git isn't connected).
- Watch the deploy until it's live and get the production URL.

## 6. Verify live

- Run `E2E_BASE_URL=<production URL> npm run e2e -- --grep @live`. Open the URL in a browser tool, if one is available, and walk the main flow once.
- If something differs from local, treat it as a `/debug` with the live URL and the error. Never try fixes directly in production.

## 7. Record

- Update docs/architecture.md: the Assumptions fixed (move them to Decisions), and new ones (e.g. a database connection limit).
- Update docs/progress.md with the live URL and the next step.
- Update docs/guardrails.md: after launch, work on branches and open pull requests, so CI and preview deploys run before `main` changes.

Report: the live URL, what changed for production, the live smoke results, and anything left for the user.

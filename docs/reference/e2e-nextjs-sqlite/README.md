# Reference: e2e + seed harness (Next.js + SQLite)

These files come from a project bootstrapped from this template, and they're verified: they pass from a fresh clone, pass with `--repeat-each=2`, and the smoke test goes red when the live-data rule is broken. `/bootstrap-project` copies and adapts them instead of writing a harness from scratch.

| File                   | Goes to                                                                                 | What to adapt                                                          |
| ---------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `playwright.config.ts` | repo root                                                                               | the DB env var name (`SHELF_DB`), the temp file prefix, the port       |
| `fixtures.ts`          | `e2e/`                                                                                  | the import paths for the db and seed modules                           |
| `teardown.ts`          | `e2e/`                                                                                  | the temp file prefix (it refuses to delete anything else)              |
| `smoke.spec.ts`        | `e2e/`                                                                                  | the title, the h1 and the live-data assertion                          |
| `seed.ts`              | `lib/`                                                                                  | the sample data, the tables to reset, one `add…` helper per main table |
| `screens.mjs`          | `scripts/`, plus `"screens": "node scripts/screens.mjs"` in package.json                | the DB env var name, the viewport widths                               |
| `seed-script.mts`      | `scripts/seed.mts`                                                                      | the import paths                                                       |
| `ci.yml`               | `.github/workflows/`                                                                    | —                                                                      |
| `tsconfig.build.json`  | repo root, and set `typescript: { tsconfigPath: "tsconfig.build.json" }` in next.config | —                                                                      |
| `vitest.config.mts`    | repo root                                                                               | the time zone, if you want a different non-UTC one                     |

What it guarantees:

- **Test-first works:** `next build` type-checks app code only (`tsconfig.build.json`), so a red unit test for code that doesn't exist yet can't stop the e2e server from starting. `npm run typecheck` still checks everything.
- **Time-zone bugs fail everywhere:** unit tests run in `America/New_York`, so mixing up the UTC and local date fails in CI (which runs in UTC), not only for users.
- **One fresh temp database per run,** shared by the server and the tests through an env var that's set once in the runner process.
- **`reuseExistingServer: false`,** so tests never run against a stale server.
- **Automatic fixtures:** every test starts with an empty database, and any console error fails the test.
- **Teardown deletes the temp database** and won't touch anything else.
- `PW_CHANNEL=chrome` uses an installed Chrome when the Chromium download is blocked.
- **Screenshots for review without improvising:** `npm run screens -- <path> <name> [--seed]` builds if needed, starts the app on a free port with a temp database, saves `test-results/screenshots/<name>-<width>.png` at each viewport and stops the server. `/build` points the reviewer at these.
- **Test records come from helpers** in the seed module (`addBook`), so a new required field changes one function, not every test.
- **Live mode:** `E2E_BASE_URL=<url> npm run e2e -- --grep @live` tests a deployed site, with no local server and only `@live` tests (read-only, no seeding). `/deploy` uses it.

Needs: `"type": "module"` in package.json, plus `allowImportingTsExtensions` if scripts import `.ts` files directly (see the Gotchas in a bootstrapped project).

For another stack, keep the same guarantees and translate the code.

# Changelog

## v3.3 (2026-12-05): ideas from Matt Pocock's skills, each checked on a real project

- **`grilling`** (background skill) now holds the interview technique. `/interview` and `/bootstrap-project` both use it, instead of one skill reading another's file. It also covers **throwaway prototypes** for visual decisions and **glossary** terms (`docs/GLOSSARY.md`).
- **Tracer-bullet milestones:** milestone 1 is the thinnest end-to-end path, and every milestone leaves the app working.
- **Test-first `/build`** (red → green → refactor, one vertical slice at a time). _Found while checking it:_
  - `next build` type-checked red unit tests and stopped the e2e server. Fixed with `tsconfig.build.json`.
  - The reviewer found a test that never exercised half its title. New rule: a test's name is a promise.
  - The new date code used `toISOString` (the UTC day). Unit tests now run in a non-UTC time zone, and the bug was proven to fail there.
- **`/retro`:** fixes the environment, not just the code, and marks fixes as project or template. _Its dry run caught a latent hazard:_ live tests could have run delete tests against production. Live mode now runs only `@live` tests and disables the database fixture.
- **`/architecture-review`:** the 3–5 changes most worth making. Its dry run on Streaks found the two deploy-blocking seams (time zone, sync DB). The skill was clarified from that run's feedback.
- **`/deploy`** plus a reference **deploy wizard** (`docs/reference/deploy-wizard.sh`): shellcheck-clean, works on macOS's bash 3.2, has a `--dry-run`, never gives preview deploys the production database, and secrets go straight into the host's prompt.
- **git-guard hook:** reads the whole command, so `git -C . push`, `bash -c "git push -f"`, `rm -fr` and `--no-verify` can't slip past prefix rules. Tested on 44 commands.
- **Prettier and a pre-commit check** (formatting, lint, types; about 4 seconds), with no Husky. CI runs the same `npm run check` as locally. Template files are pre-formatted.
- **Two-angle review** in `/review-integrate`: spec conformance and standards, in parallel.
- Bootstrap records the template version in CLAUDE.md, and `/retro` checks the CHANGELOG before proposing a fix that already exists.
- `docs/GUIDE.md` includes the lifecycle diagram (`docs/images/lifecycle.png`) showing all 14 commands.
- The reviewer now also checks accessibility (errors on the right field; focus, Escape and focus return), which reviews kept finding.

## v3.2 (2026-12-05)

- **New `/interview` skill: plan before building.** It questions you relentlessly, round by round, with a recommended answer for each question, until every decision is made, then writes `docs/specs/NN-<slug>.md`. The spec covers scope, flows, data, edge cases, UI states, testable acceptance criteria, a milestone plan and a decision log. It writes no code, and it hands off to a fresh session to build. Inspired by Matt Pocock's `grill-me` and Thariq Shihipar's spec-interview workflow.
- `docs/specs/TEMPLATE.md`: the spec format.
- Bootstrap runs `/interview` in `quick` mode, or reuses an approved spec.
- `/build` accepts `docs/specs/<file>.md milestone <n>` and won't re-ask what a spec decided. For big or open-ended work with no spec, it recommends `/interview` first.
- `/parallel-plan` uses the spec's parallel-safe milestones. The reviewer treats spec decisions and acceptance criteria as the bar.
- CLAUDE.md, README and GUIDE updated.

## v3.1 (2026-12-05)

- Added `docs/GUIDE.md`: a step-by-step guide for the human, from one-time setup through `/bootstrap-project`, the `/build` loop, `/debug`, `/polish`, `/handoff`, parallel mode and deployment.

## v3: fixes from the Streaks run (2026-12-05)

Each change below fixes a problem found while building Streaks with v2. A fresh project ("Shelf") was then bootstrapped from v3 to check the fixes.

### Browser testing is built in

| Problem in the Streaks run                                                                                                                                     | Change                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No test harness, so I improvised scripts outside the repo: 6 false failures (stale servers, a DB deleted under a running server, wrong locators, fake timings) | Bootstrap sets up Playwright with `webServer`, a fresh temp DB per run and `reuseExistingServer: false`. A **verified reference harness** is in `docs/reference/e2e-nextjs-sqlite/` |
| No seed data; one seed attempt failed because the tables didn't exist yet                                                                                      | `npm run db:seed` uses the app's own migrations; the e2e `db` fixture seeds through the same code                                                                                   |
| Browser tests weren't in CI and couldn't be reused                                                                                                             | `e2e/` lives in the repo, and CI runs it                                                                                                                                            |
| The reviewer couldn't check the UI                                                                                                                             | The reviewer may run `npm run e2e`; `/build` passes it screenshots                                                                                                                  |
| A test that could never fail                                                                                                                                   | Testing rule plus `/build` and `/debug`: **prove the key test fails** without the change                                                                                            |
| Hidden routes and route announcers matched locators twice                                                                                                      | Testing rule: role-based, visible-only locators; filter alerts by text                                                                                                              |
| _(found while checking v3)_ Tests passed only because of run order                                                                                             | Fixtures that reset state are **automatic**; e2e runs with `--repeat-each=2`                                                                                                        |

### Framework surprises are written down

| Problem                                                                                         | Change                                                                                                                                  |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Next 16 traps (`connection()`, `proxy`, hidden routes, generated types) were only found by luck | CLAUDE.md rule: read the docs bundled with the project before using an unfamiliar major version. Bootstrap records traps in **Gotchas** |
| The same surprises came up again in later sessions                                              | `architecture.md` has a **Gotchas** section, read before UI or framework work; `/debug` and `/polish` add to it                         |
| Typecheck failed on a fresh clone                                                               | Bootstrap step 7: **fresh-clone check** of every command, with zero warnings                                                            |
| A dependency conflict from an unpinned runtime                                                  | Bootstrap pins the runtime (`.nvmrc`, `engines`, CI) and fixes conflicts by version, never with `--force`                               |

### Review loop

| Problem                                                  | Change                                                                                                        |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Every review flagged "docs not updated"                  | `/build` updates docs **before** review; the reviewer ignores doc staleness                                   |
| A custom reviewer prompt every time                      | A standard brief: base commit, goal, actual check and e2e results, screenshots, focus areas                   |
| Assumptions that only break later (server-clock "today") | **Assumptions** section; the reviewer suggests entries; `/handoff` raises them when the next step crosses one |
| Rejected form input was lost (React form reset)          | Recorded as a stack Gotcha, with the fix pattern in the reference app                                         |

### Parallel mode

| Problem                                                         | Change                                                                                                    |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Agents couldn't start their reviewer and self-reviewed silently | They must write "self-reviewed only" in the Handoff; `/review-integrate` **always** reviews independently |
| A test file wasn't an owned path                                | Owning `x.ts` includes `x.test.ts` and `x.spec.ts`                                                        |
| Shared docs weren't owned by any task                           | Tasks write notes in their Handoff; `/review-integrate` moves them into the shared docs                   |
| Ports and DBs had to be set up by hand per agent                | The task template has an **Environment** section (port, DB, commands)                                     |
| A schema change risked existing data                            | Task 0 must check that a populated old database upgrades cleanly                                          |
| Reviewers couldn't check the combined result                    | `/review-integrate` runs an e2e test across task boundaries after merging                                 |

### Approvals

| Problem                                                | Change                                                                                                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| "Ask before merging" was ambiguous while you were away | Merge policy in `docs/guardrails.md`, or a one-off `/review-integrate merge`                                                    |
| Approval prompts for every routine command             | Bootstrap allow-lists the check, build, e2e and seed commands; settings pre-allow `git rev-parse` and `git worktree add/remove` |

### How v3 was checked (Shelf)

- Bootstrapped from v3. Pinning the runtime first avoided the dependency conflict, and the **browser tests passed the first time**, with 0 harness failures (v2 had 6).
- The fallback path worked: the Chromium download was blocked, so it used `PW_CHANNEL=chrome` and recorded that in Gotchas.
- **Mutation checks:**
  - Removing `connection()` turns the smoke test red ("0 books", frozen at build).
  - Removing the input echo turns the rejected-input test red.
- **Fresh clone:**
  - `npm ci`, check, build, e2e and seeding a new DB all passed.
  - No server was left running and no temp databases were left behind.
- **A real `/build` with the new review brief:** the reviewer ran e2e with `--repeat-each=2` and found an order-dependent test in the harness itself. That fix is now in the reference harness and the testing rule. It passed 12 of 12.
- **Found while checking:** reference files left in a bootstrapped project broke typecheck (6 errors). Bootstrap now deletes `docs/reference/` after copying.

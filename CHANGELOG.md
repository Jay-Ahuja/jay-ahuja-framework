# Changelog

All notable changes to this template. Versions follow [Semantic Versioning](https://semver.org/):

- **patch:** wording and doc fixes
- **minor:** new skills or rules
- **major:** changes an existing app must adapt to

Each entry says what changed and the real problem that prompted it. Apps record their version in CLAUDE.md; `/template-sync` uses these entries to explain an upgrade.

## [Unreleased]

From two milestone retros on an app built from this template.

### Added

- **`npm run screens` (reference `scripts/screens.mjs`), and `/build` step 4 uses it.** To save screenshots for the reviewer, `/build` wrote a throwaway spec into `e2e/`, ran it and deleted it; to look at a page with other data it hand-started the server on another port with a temp database, and had to put a script in the project root before it could import Playwright. It happened in two milestones running. `npm run screens -- <path> <name> [--seed]` builds if the source changed, starts the app on a free port against a temp database (seeded with `--seed`), saves full-page screenshots at the app's viewports to `test-results/screenshots/<name>-<width>.png`, then stops the server and deletes the database. Bootstrap installs it with the rest of the reference harness, and the weekly harness smoke test runs it.
- **When the right result looks like nothing happened, change the starting state first** (`.claude/rules/testing.md`). A browser test for "Retry on an item that still fails keeps it failed" passed whether or not Retry did anything: the error shown was the same before and after. The red step couldn't expose it (the button didn't exist yet); the reviewer did. The rule now says to make the starting state differ from the expected end state (a different error, a marker value) whenever the expected result is "unchanged", "still failed" or "skipped".
- **Test reused code with the state only the new caller brings** (`.claude/rules/testing.md`, under "Failure paths are part of the slice"). Extracting a shared step for a second caller turned "update only if it changed" into "always update". Harmless for the first caller, which never had an existing value; on the second it could overwrite a good one. Tests covered the new caller's happy path only, and the reviewer caught it.
- **Create test records with helpers in the seed module** (`.claude/rules/testing.md`; the reference `seed.ts` now exports `addBook`). A browser test inserted a record by hand with a made-up file path. When the page started showing that file, the request 404'd, the console-error fixture failed the test, and it cost an e2e cycle; the same inline `INSERT` had been copied into two unit tests. With one helper per main entity, a new required field changes one function.

### Changed

- **The Next step names the exact command to type** (`/handoff`, `/build` step 5, and a new first Workflow bullet in CLAUDE.md). After `/clear` the user typed "continue"; `docs/progress.md` said to run `/build …`, but `/build` is user-only (`disable-model-invocation`), so Claude couldn't start it and the user had to work out the command themselves. The Next step is now written as "Type: `<exact command>`" on its own line, and CLAUDE.md tells Claude to answer "continue" with that command.
- **The release steps check that the tag matches `VERSION`** (MAINTAINING.md). Release 3.5.0 was tagged `v3.4.2`: that commit's `VERSION` says 3.5.0 but there was no `v3.5.0` tag, so `/template-sync --to v3.5.0` failed with "tag not found".

## [3.5.0] - 2026-12-05

From a retro on an app built from this template, after two milestones: every finding was something any next app would hit.

### Added

- **Failure paths are part of the slice** (`.claude/rules/testing.md`). `/build` says to start with the happy path, but nothing made the failure branches a condition of finishing. A method shipped with every `catch` untested and held three bugs, two of which showed the user a wrong state; a reviewer found them because no test could. The rule now says a method with a `catch`, a guard clause or an error return isn't finished until each branch has a test, written before the slice is committed.
- **A negative assertion against a fake proves only what the fake can do** (`.claude/rules/testing.md`). The same finding came back in two consecutive builds: `not.toContain("secret")` where no secret was ever passed in, and `not.toContain("transition")` against a fake with no transition method. "Prove it can fail by breaking the key line" can't catch these — there is no line to break. The rule now says to assert "we never do X" against something that could really do X: the real interface, or the source itself.
- **Assert that every programmatic edit applied** (Engineering rules in CLAUDE.md). Twice, a string replacement matched nothing and vanished without an error, because the formatter had rewrapped the text being matched; one of them surfaced only as a typecheck failure much later.

### Fixed

- **`/build` pointed the reviewer at a directory Playwright deletes.** The screenshot step said to save to `test-results/`, which is Playwright's default `outputDir` — emptied at the start of every run. A reviewer opened it and found nothing, and a handoff citing those paths pointed at nothing. The step now names `test-results/screenshots/`, and the reference Playwright config sets `outputDir: "test-results/pw-output"` so the run clears only its own output. `/polish`'s `test-results/polish/` screenshots survive a run for the same reason.
- **Test counts in docs came from memory.** `docs/progress.md` recorded the wrong e2e count in two milestones running (13 for 15, then 27 for 29), caught both times by a reviewer. `/build`'s doc step now says to take any count from the runner (`npm run e2e -- --list`), not from a remembered run.

### Changed

- **`/build` asked for screenshots "at 375px and desktop",** which assumes a web app; on a fixed-size desktop app it contradicted the app's own generated `frontend.md` ("no responsive or mobile work needed"). It now says "at the app's real viewport(s)". `/polish` still names 375px and desktop, where the breakpoints are the point.

## [3.4.1] - 2026-12-05

### Fixed

- **`/interview` on a brand-new app pointed you at `/build`,** which would start building with nothing set up. It now suggests `/bootstrap-project` when the app isn't set up yet; bootstrap picks up the approved spec and skips its own interview.

### Changed

- The lifecycle diagram shows the path for an important app: `/interview` first, then `/bootstrap-project`. The guide and README say the same.

## [3.4.0] - 2026-12-05

Published as a public template repository, under the name `jay-ahuja-framework`.

### Added

- **`/template-sync`** and `scripts/template-sync.mjs`: pull later template improvements into an app built from an earlier version. The script compares three copies of each file: the version the app started from, the latest version, and the app's own copy. Files you never changed update automatically. Files you changed get a merge draft, and the files that are partly yours (CLAUDE.md, settings.json, rules, guardrails) get the upstream diff to fold in. Tested with throwaway git repos, and on Shelf (v3.0.0 → v3.4.0).
- **`template.json`**: lists which files belong to the template only, which ones are synced, and which ones are merged.
- **Template CI:** consistency checks (frontmatter, slash commands, file references and links, manifest, version), 48 tests (the git-guard hook and template-sync), shellcheck and Prettier.
- **A weekly harness smoke test:** a fresh `create-next-app@latest`, plus `docs/reference/` applied as its README says, plus every check, the build, e2e twice, live mode and the pre-commit hook. A framework change that breaks the template shows up as a red run, not as a broken new app.
- `VERSION`, `LICENSE` (MIT), `CONTRIBUTING.md`, `MAINTAINING.md`, `SECURITY.md`, issue and PR templates, and a README that works as a landing page.

### Changed

- Bootstrap records `Template: <repo URL> v<VERSION>` in CLAUDE.md, and removes the template-only files from new apps.

### Fixed

- **`/build` was never committed.** The `.gitignore` line `build/` (meant for build output) also matched `.claude/skills/build/`. Every git copy of the template, and every app made from one, silently lacked the main command; only folder copies such as zips had it. Now anchored to `/build/` and `/dist/`, and the template check fails on any shipped file that git would ignore. Found by running the checker on a fresh clone.
- Five skills had an `argument-hint` starting with `[`, which YAML reads as a list instead of text: `/retro`, `/polish`, `/deploy`, `/architecture-review`, `/review-integrate`. Found by the new frontmatter check.

## [3.3.0] - 2026-12-05

Ideas from Matt Pocock's skills, each checked on a real project.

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

## [3.2.0] - 2026-12-05 (untagged)

- **New `/interview` skill: plan before building.** It questions you relentlessly, round by round, with a recommended answer for each question, until every decision is made, then writes `docs/specs/NN-<slug>.md`. The spec covers scope, flows, data, edge cases, UI states, testable acceptance criteria, a milestone plan and a decision log. It writes no code, and it hands off to a fresh session to build. Inspired by Matt Pocock's `grill-me` and Thariq Shihipar's spec-interview workflow.
- `docs/specs/TEMPLATE.md`: the spec format.
- Bootstrap runs `/interview` in `quick` mode, or reuses an approved spec.
- `/build` accepts `docs/specs/<file>.md milestone <n>` and won't re-ask what a spec decided. For big or open-ended work with no spec, it recommends `/interview` first.
- `/parallel-plan` uses the spec's parallel-safe milestones. The reviewer treats spec decisions and acceptance criteria as the bar.
- CLAUDE.md, README and GUIDE updated.

## [3.1.0] - 2026-12-05 (untagged)

- Added `docs/GUIDE.md`: a step-by-step guide for the human, from one-time setup through `/bootstrap-project`, the `/build` loop, `/debug`, `/polish`, `/handoff`, parallel mode and deployment.

## [3.0.0] - 2026-12-05

Fixes from the Streaks run.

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

## [2.0.0] - 2026-12-05

### Changed

- Rebuilt for a solo developer. `/build` is the default single-agent loop (plan, implement, check, review, commit). Parallel mode (`/parallel-plan`, `/implement-task`, `/review-integrate`) is opt-in.
- Real permissions in `settings.json`, commands in CLAUDE.md, a read-only reviewer that can see diffs, skills with numbered steps and stopping points, and `/debug` and `/polish`.

## [1.0.0] - 2026-12-05 (the version this repo started from)

### Added

- First version: CLAUDE.md, architect, developer and reviewer agents, plan, implement, review and handoff skills, docs as memory, and task files with owned paths.

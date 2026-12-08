# How to use this template: from first prompt to deployment

For you, the human. Claude doesn't need to read this file.

## Overview

You describe what you want in plain words, and Claude Code does the building, testing and reviewing through a handful of slash commands. Your job is to decide what to build, approve plans, try the result, and say yes to anything that leaves your machine.

The template is a GitHub repository of instructions, not code. Every new app starts as a copy of it. Inside are:

- **CLAUDE.md**: the house rules Claude reads at the start of every session.
- **.claude/skills/**: the slash commands below.
- **.claude/agents/reviewer.md**: a separate reviewer that checks Claude's work without having seen it being written.
- **docs/**: the project's memory (progress, requirements, architecture and its Gotchas, guardrails).

| Command                                                  | When you use it                                                               | What you get back                                                                         |
| -------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `/bootstrap-project <idea>`                              | Once, at the start of a new app                                               | A quick interview, then a running app with tests, seed data, CI and a filled-in CLAUDE.md |
| `/interview <idea or feature>`                           | Before anything big: a new app, a major feature, anything with open questions | A detailed spec in `docs/specs/` with every decision made and a milestone plan. No code   |
| `/build <feature>`                                       | Most of the time                                                              | The feature, tested in a real browser, independently reviewed and committed               |
| `/debug <symptom>`                                       | Something is broken                                                           | The root cause, a test that reproduces it, the fix                                        |
| `/polish [area]`                                         | Before showing anyone                                                         | Screenshots of every state, plus fixes for phone layout, accessibility and speed          |
| `/handoff`                                               | When you stop for the day                                                     | An up-to-date progress.md, so the next session picks up instantly                         |
| `/retro [since]`                                         | After a session or milestone                                                  | The fixes to rules, skills and tests that stop the same problem from happening again      |
| `/architecture-review`                                   | Every few milestones                                                          | The 3–5 structural changes most worth making, ranked                                      |
| `/template-sync`                                         | After you release a new template version                                      | The app upgraded to it, with your customisations kept                                     |
| `/deploy [host]`                                         | When you're ready to go live                                                  | A live URL, after production fixes, a guided account setup and live tests                 |
| `/explain-code <target>`                                 | When you want to understand something                                         | A walkthrough of how that code works and what to check in it                              |
| `/parallel-plan`, `/implement-task`, `/review-integrate` | Rarely: a big feature that splits into independent parts                      | 2–3 agents building at once, then reviewed and merged                                     |

The lifecycle: **set up once → `/bootstrap-project` (with a quick interview, or after a full `/interview` for an important app) → `/interview` before big features → loop on `/build`** (`/debug` when something breaks, `/handoff` at the end of each session) **→ `/polish` → deploy.**

![The project lifecycle: all 15 commands and how they connect](images/lifecycle.png)

## One-time setup

This takes about 15 minutes, and you only ever do it once.

1. **Install the tools.** You need Git, Node.js (version 22 or newer), the GitHub CLI (`gh`, signed in with `gh auth login`) and Claude Code, signed in. For Claude Code's installation steps, follow the current guide at https://docs.claude.com.
2. **Get your own copy of the template.** This copy is _your_ template: your stack and your policies, inherited by every app you make.
   - **Fork it** (recommended). A fork keeps the version tags that `/template-sync` uses to compare versions, and lets you pull upstream releases later. Then, in your fork's settings, tick **Template repository**.
   - Or click **Use this template**. That copies the files but **not the history or tags**, so tag your copy before making any apps: `git tag -a v$(cat VERSION) -m "start" && git push --follow-tags`.
3. **Choose your default stack.** In `docs/architecture.md`, fill in **Preferred default stack**, for example `Next.js + TypeScript + Tailwind, SQLite locally, Vitest + Playwright`. Using the same stack every time is the biggest speed-up there is: Claude gets it right, and the tested browser-testing setup in `docs/reference/` applies directly.
4. **Choose your merge policy.** In `docs/guardrails.md`, tick one box. Either Claude asks before merging finished work into your local main branch (the default), or it may merge when every review and check passes. Pushing to GitHub always needs your approval either way.
5. **Commit, tag and push** those two edits (`git tag -a v3.4.1 -m "my defaults"`, then `git push --follow-tags`). From now on, every new app inherits them.

Whenever you improve the template (a new rule, a better skill), change it in your template repository and tag a new version (see MAINTAINING.md). Apps you've already created get the change with `/template-sync`.

## Starting a new app

A new app goes from idea to a running, tested skeleton in about 20–30 minutes, most of it Claude working on its own.

1. **Create the repo.** On GitHub, open your template repository, click **Use this template**, and name the new repo. Then:
   ```sh
   git clone git@github.com:<you>/<app>.git
   cd <app>
   claude
   ```
2. **Type your first prompt.** One sentence about the idea is enough:
   ```
   /bootstrap-project a reading list where I add books and mark them read
   ```
   **For an app that matters,** start with `/interview <idea>` instead. It asks many more questions, covering every flow, edge case and non-goal, and writes the spec without touching code. Approve it, `/clear`, then run `/bootstrap-project`: it finds the approved spec and skips its own quick interview (step 3).
3. **Answer the interview.** Bootstrap runs a quick /interview: a few rounds of multiple-choice questions, each with a recommended answer you can accept. Your answers become a spec in docs/specs/. Answer briefly and concretely, for example: "just me, no accounts. v1 = add books, mark read, delete, filter. no ratings or search. local first, deploy later." The **non-goals** answer matters most, because it stops Claude from building things you didn't ask for.
4. **Approve the proposal.** Claude reads back the spec, then proposes the stack, the folder layout and a first milestone of 3–6 `/build` steps. Read the milestone list carefully: it's your roadmap. Change anything you disagree with, then say **go**.
5. **Let it set things up.** Without further input, Claude:
   - scaffolds the app and pins the Node version
   - sets up unit tests and real-browser tests (Playwright, with a fresh test database every run)
   - adds a seed-data command and a CI workflow
   - writes the exact commands into CLAUDE.md
   - records framework surprises in **Gotchas**
6. **Check the report.** Bootstrap ends by cloning the repo fresh and running every command. The report should say all checks, the build and the browser tests passed, with zero warnings. If it doesn't, ask Claude to fix it before you build anything.

If the browser download is blocked on your machine, Claude switches to your installed Chrome (`PW_CHANNEL=chrome`) and notes it in Gotchas. You don't need to do anything.

## Plan first: /interview

`/interview` turns an idea into a spec with every decision already made, before any code is written. It follows the "grill me" pattern popularised by Matt Pocock: Claude questions you relentlessly until nothing is left undecided, then writes it all down. Use it for a new app you care about, any big feature, and anything where you catch yourself saying "it depends." Skip it for small, obvious changes.

```
/interview let friends see my reading list and recommend books to me
```

**What a session looks like**

1. Claude reads the code and docs first and looks facts up itself, so it only asks you for _decisions_.
2. It maps every open decision across 11 areas: why and who, scope, flows, data, edge cases, UI states, permissions, integrations, scale, deployment and acceptance. It asks the decisions others depend on first, because those answers remove whole branches.
3. It asks in rounds of up to 4 multiple-choice questions. Each has a **recommended** option with a one-line reason; pick it, pick another, type your own, or say "you decide".
4. It pushes back. It points out contradictions with earlier answers, offers simpler versions, and flags scope creep ("that's a second feature; park it?"). If you overrule a recommendation, it records that and moves on.
5. Every decision is written to the spec as it's made, so nothing is lost if the session ends.
6. There's no question limit: a big feature can take 40+ questions and 30–45 minutes. If the list of open decisions keeps growing past about 40, Claude suggests splitting the work into smaller specs.

**How it ends**

When no decisions are left, Claude writes the full spec to `docs/specs/NN-<name>.md`:

- summary, scope and non-goals
- every user flow, step by step
- the data model
- an edge-case table and UI states
- testable acceptance criteria
- a milestone table of `/build`-sized steps, with the parallel-safe ones marked
- a decision log showing who decided what

It reads back a short summary and waits for your confirmation. Read the decisions marked "Claude decided": those are the ones to veto.

**Then build from it in a fresh session.** Type `/clear` and run:

```
/build docs/specs/02-sharing.md milestone 1
```

The spec is now the source of truth. `/build` won't re-ask what it already decided, and the reviewer checks the code against it. If building reveals the spec was wrong, Claude stops, proposes the change and records it in the decision log. `/parallel-plan` uses the spec's parallel-safe milestones to split work.

**Revising a spec later:** `/interview docs/specs/02-sharing.md` reopens it, starting from what's changed or unresolved.

## The daily loop: /build

`/build` is the command you'll use about 90% of the time: one feature per run, a few minutes to half an hour each.

```
/build mark books read and delete them
```

What happens:

1. Claude reads progress.md and the Gotchas, then writes a short plan in chat: which files it will touch and how it will test them. It stops and asks if the change touches more than about 8 files, changes the database structure, or adds a significant library.
2. It builds in small steps, with a local commit after each one that works. Every commit runs a quick pre-commit check (formatting, lint, types: a few seconds).
3. It builds **test-first**, one thin end-to-end slice at a time. It writes the test (a unit test for logic, a browser test in real Chrome for anything you can see or click), watches it fail for the right reason, writes just enough code to pass, then tidies up. The test is proven able to catch a broken feature before the feature exists.
4. It updates the docs (progress, requirements checkboxes, Gotchas, Assumptions).
5. A separate **reviewer** that has only seen the code change checks it, including running the browser tests itself. Claude fixes what the reviewer finds.
6. You get a report: what was built, how to try it, commits, real test results, and what the reviewer found.

**Writing a good request**

- One feature per `/build`. With a spec, name the milestone: `/build docs/specs/02-sharing.md milestone 1`. The spec answers the questions, so Claude doesn't re-ask them.
- Say what it should do and any limits: "/build delete a book, with a confirmation step; deleting can't be undone."
- Leave out how to build it, unless you care.
- If a request is too vague to build, Claude asks up to three questions. If you'd rather it just decide, say so.

**Your part after each /build** (about 2 minutes)

1. Read the report's "reviewer findings" and "left unfixed" lines.
2. Try the feature: `npm run dev`, then open http://localhost:3000. For realistic data, run `npm run db:seed` first.
3. If something's off, say it in plain words ("the delete button is too easy to hit on a phone"), and Claude fixes it in the same session.

**Keep sessions fresh.** Type `/clear` between features. progress.md carries everything forward, and a fresh context makes Claude sharper than a long, cluttered one.

## When something breaks: /debug

Describe the symptom the way you saw it, not your guess at the cause:

```
/debug when a rename fails, the text I typed disappears
```

Claude then:

1. reproduces it on purpose, usually as a failing test
2. if a test is what's failing, proves whether the app or the test is wrong
3. finds the root cause with evidence (logs, the framework's own source) rather than guessing
4. fixes the cause, not the symptom
5. checks for the same bug elsewhere
6. records the lesson in Gotchas, so it doesn't happen again

If Claude can't reproduce it, it says what it tried and asks you for the missing detail: steps, the URL, or a screenshot.

| You see                        | What it means                       | What to do                                                                                       |
| ------------------------------ | ----------------------------------- | ------------------------------------------------------------------------------------------------ |
| Reviewer verdict **ship**      | No blockers found                   | Nothing. Skim the nits if you're curious                                                         |
| Reviewer verdict **fix first** | A blocker or should-fix was found   | Claude fixes it in the same `/build`; check the report says so                                   |
| "Self-reviewed only"           | No independent review happened      | Ask Claude to run the reviewer on the change (in parallel mode, `/review-integrate` always does) |
| A failing browser test         | The app or the test is wrong        | Let Claude show which, with evidence, before anything is changed                                 |
| "Not checked" items            | Things the reviewer couldn't verify | Check them yourself when you try the feature                                                     |

## Before showing anyone: /polish

`/polish` is what turns "it works" into "it feels finished." Run it after a milestone, before a demo, and before deploying.

```
/polish            # the screens changed recently
/polish signup     # one area
```

Claude screenshots every state of every screen in scope:

- normal, loading, empty and error states
- very long text and many items
- phone width (375px) and desktop, in light and dark mode

Then it looks at each screenshot and checks:

- nothing overflows or wraps awkwardly
- every control has a specific name for screen readers ("Delete Dune", not "Delete")
- keyboard focus is always visible
- clicks feel instant, even on a slow network

It fixes what's clearly wrong and asks you about anything that's a design choice. The before and after screenshots are saved in `test-results/polish/`. Look at a few: it's the fastest way to judge the app's quality.

## Ending and resuming: /handoff

Run `/handoff` whenever you stop: end of the day, before switching projects, or before a long break. Claude:

1. checks for uncommitted work and leftover worktrees
2. runs every check and the browser tests, so what it records is verified rather than assumed
3. rewrites `docs/progress.md` with what works, what's half-done, known bugs and decisions waiting on you
4. writes the next step as the exact command to type, such as `/build ...`

If the next step crosses one of the project's **Assumptions** (for example, deploying when "today" comes from the server's clock), the handoff warns you there.

To resume, open a terminal in the project, run `claude`, and type `continue`. Claude reads progress.md first, so you never re-explain anything, and replies with the command to type next: it can't start `/build` and the other workflow commands itself. You can also paste the suggested `/build ...` line directly.

## Keeping it healthy: /retro and /architecture-review

**`/retro`**, after a session or a milestone, looks at what went wrong:

- fix-up commits, review findings, tests that were wrong
- anything you had to answer twice

It traces each problem to a cause in the _environment_ (a missing rule, a vague skill step, a test-harness gap) and proposes the exact fix, most severe first. You pick which to apply. Fixes that every future app would need are saved to `docs/retro-for-template.md`, ready to copy into your template repository. That's how the template keeps getting better.

**`/architecture-review`**, every few milestones, finds where the code is starting to decay:

- duplicated rules
- files doing three jobs
- thin wrappers
- names drifting from the glossary
- the files that change most often

It writes a ranked report with 3–5 opportunities (the problem with evidence, the proposed shape, payoff, cost and risk), and asks which one you want. The one you pick becomes a normal `/build refactor: ...`, or an `/interview` if it changes behaviour. It writes no code itself.

Both record each run (date, commit and milestone) in the **Maintenance** section of `docs/progress.md`, even when they change nothing. `/build` and `/handoff` read that section before suggesting either one again, so the suggestion comes from a record rather than a guess.

### Keeping older apps up to date: /template-sync

Apps built months ago don't get template improvements on their own. Run `/template-sync` in the app. It reads the `Template: <url> vX.Y.Z` line in CLAUDE.md, explains what changed (from the CHANGELOG) and shows the plan before touching anything:

- **files you never changed** (skills, the guide, hooks) update automatically. Differences that are only formatting don't count as your edits.
- **files you changed and the template also changed** get a 3-way merge draft. Claude resolves it with you, keeping your edit and the template's fix.
- **files that are partly yours** (CLAUDE.md, settings.json, rules, guardrails) get the template's change _folded into_ your version. Your commands, permissions and path globs stay.

Then it runs every check and the browser tests, and commits as `chore: sync template v3.3.0 → v3.4.0`.

## Big features: parallel mode

Use parallel mode only when a feature splits into parts that barely touch each other, for example user accounts and a marketing landing page. If both parts would change the same database tables, pages or layout, use `/build` instead: it's faster overall. Two or three agents at once is the most one person can usefully supervise.

1. **Plan it** in your main session:
   ```
   /parallel-plan v2: user accounts + marketing landing page
   ```
   Claude checks that the feature really splits; telling you to use `/build` instead is a fine answer. It builds the shared groundwork first (database changes, route moves) and checks that your existing data survives the upgrade. Then it proposes 2–3 tasks, each with its own files, port and test database. Say **go**, and it writes a task file for each and prints the commands for the next step.
2. **Run each task in its own terminal:**
   ```sh
   claude --worktree auth
   # inside that session:
   /implement-task docs/tasks/01-auth.md
   ```
   Each agent works in its own copy of the repo (a git worktree), edits only the files it owns, tests on its own port, and fills in a Handoff section when done. You can watch them or walk away.
3. **Merge in your main session** when every task has finished:

   ```
   /review-integrate
   ```

   For each branch, an independent reviewer checks the changes and confirms the agent stayed within its own files. Claude then merges the branches one at a time, running every check, the build and the browser tests after each. Finally it runs a browser test across the combined features (for example: landing page → sign up → app), updates the shared docs and removes the worktrees.

   It asks before merging, unless your guardrails pre-approve local merges or you type `/review-integrate merge`.

## Deploying: /deploy

```
/deploy            # uses your stack's usual host, e.g. Vercel for Next.js
```

1. **Readiness.** It checks that main is clean and green, lists every **Assumption** that breaks in production (a local SQLite file, the server's clock deciding "today", no rate limiting), and suggests `/polish` if you haven't run it recently.
2. **Plan.** It proposes each production fix and the environment variables needed, and waits for your approval. Real product decisions (which database provider, how to store time zones) get a short interview first.
3. **Prepare.** It makes each fix test-first, like `/build`:
   - an `.env.example` with no real values
   - an app that fails fast when a setting is missing
   - **live smoke tests:** read-only tests tagged `@live` that run against the real site. Against a deployed URL, only those can run, and the test database is never touched.
4. **The wizard.** It generates `scripts/deploy-wizard.sh` and asks you to run it **in your own terminal**:

   ```sh
   bash scripts/deploy-wizard.sh --dry-run   # see every step first
   bash scripts/deploy-wizard.sh
   ```

   The wizard walks you through what only you can do:

   - sign in and link the project
   - create the database
   - type each secret straight into the host's own prompt (secrets never pass through the chat)
   - connect Git so pushes deploy

   Previews never get production's database.

5. **Ship.** With your approval, it pushes main and waits for the deploy to finish.
6. **Verify.** It runs the live smoke tests against the production URL and walks the main flow in a browser. Anything different from local becomes a `/debug`.
7. **Record.** It saves the live URL, moves the fixed Assumptions to Decisions, and switches you to branches and pull requests from now on: CI and preview URLs run before anything reaches `main`.

## Your job vs Claude's job

Claude handles the typing, testing and checking. You keep the decisions and anything that can't be undone.

|                          | You                                              | Claude                                       |
| ------------------------ | ------------------------------------------------ | -------------------------------------------- |
| What to build            | Scope, priorities, non-goals                     | Asks questions when it's unclear             |
| Plans                    | Approve or change them                           | Proposes them and stops for big changes      |
| Code, tests, docs        | Spot-check with `/explain-code`                  | Writes them, commits locally                 |
| Quality                  | Try each feature; judge design choices           | Unit tests, browser tests, review, `/polish` |
| Merging into local main  | Approve, or pre-approve in guardrails            | Merges one branch at a time with checks      |
| Pushing and deploying    | Always approve                                   | Asks every time                              |
| Accounts, secrets, money | Do these yourself (the deploy wizard guides you) | Never sees real secrets                      |

**What's enforced and what's only asked.** `.claude/settings.json` and the git-guard hook actually block reading `.env` files, force-pushing in any spelling, and skipping the pre-commit checks. They require your approval for push, reset --hard, rebase and recursive deletes, even when the command is disguised (`git -C . push`, `cd x && git push`). Rules like "ask before major changes" and file ownership in parallel mode are instructions Claude follows, not locks. That's why every change gets an independent review. `docs/guardrails.md` lists exactly which is which.

**Learning as you go.** After a `/build`, try `/explain-code last commit`. It walks through what was built, why it was done that way, and what you'd check if someone else had written it. Its optional exercise at the end is a quick way to build your own review skills.

## Troubleshooting

| Symptom                                              | Likely cause                                             | Fix                                                                                                |
| ---------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| A slash command doesn't appear                       | Claude wasn't started inside the project folder          | `cd` into the repo, then run `claude`                                                              |
| Many approval prompts for routine commands           | The command isn't on the allow list                      | Approve once with "always allow", or ask Claude to add it to `.claude/settings.json`               |
| `npm run e2e` can't download a browser               | The network blocks Playwright's download                 | Run `PW_CHANNEL=chrome npm run e2e` to use your installed Chrome                                   |
| A browser test fails right after you changed nothing | Tests depend on run order, or a leftover server          | Run `npm run e2e -- --repeat-each=2`; the template's fixtures reset the database before every test |
| The page shows old data after a change               | Framework caching (in Next 16, a missing `connection()`) | Check Gotchas; `/debug` it with the symptom                                                        |
| Claude seems to have forgotten the project           | A long, cluttered session, or progress.md is out of date | `/clear`, then `continue`; run `/handoff` more often                                               |
| Claude keeps building more than you asked            | The request was vague, or non-goals are missing          | Narrow the `/build` request; add non-goals to `docs/requirements.md`                               |
| Two parallel tasks keep conflicting                  | The feature didn't really split                          | Stop, merge what's done, and finish the rest with `/build`                                         |
| A commit is rejected by "pre-commit"                 | Formatting, lint or a type error                         | `npm run format`, fix what it names, commit again. Never `--no-verify` (the hook blocks it anyway) |
| "git-guard" asks or blocks a command                 | The command pushes, deletes or rewrites history          | Approve if you meant it; force-pushes must be done by you, in your own terminal                    |
| It works locally but fails once deployed             | An Assumption broke (disk, clock, secrets)               | Read Assumptions in `docs/architecture.md`; `/debug` with the live URL and the error               |

## Cheat sheet

```
# New app
GitHub → your template → Use this template → git clone → cd → npm install → claude
/bootstrap-project <one-sentence idea>       quick interview → approve milestones → "go"
  (important app: /interview <idea> → approve spec → /clear → /bootstrap-project)

# Big feature or open questions: plan first
/interview <feature>                         answer rounds → confirm the read-back → /clear
/build docs/specs/NN-<name>.md milestone 1   then milestone 2, 3...

# Every session
claude → continue                            (or paste the /build line from progress.md)
/build <one feature>                         try it at localhost:3000 → /clear
/debug <what you saw>                        when something breaks
/polish                                      before a demo or deploy
/handoff                                     before you stop

# Big, separable feature
/parallel-plan <feature or spec> → "go"
claude --worktree <slug> → /implement-task docs/tasks/NN-<slug>.md   (one terminal per task)
/review-integrate [merge]

# Keep it healthy
/retro                                       after a session or milestone
/architecture-review                         every few milestones
/template-sync                               after a new template release

# Deploy
/deploy → approve plan → bash scripts/deploy-wizard.sh (your terminal) → approve push
→ live smoke tests → PRs from now on

# Useful commands in any bootstrapped app
npm run dev        npm run check      npm run e2e        npm run format
npm run db:seed    npm run build      /explain-code last commit
```

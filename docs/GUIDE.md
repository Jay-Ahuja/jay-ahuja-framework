# The guide

For you, the human. Your agent doesn't need to read this file.

**New here? Read one page first:** [Claude Code](start/claude-code.md) · [Codex](start/codex.md) · [Antigravity](start/antigravity.md). This guide has the detail behind it.

You say what you want in plain words, and a coding agent builds, tests and reviews it. You decide what to build, approve plans, try the result, and say yes to anything that leaves your machine.

![The project lifecycle: the main commands and how they connect](images/lifecycle.png)

## Just say it: how requests are handled

You don't have to know the commands. The agent sizes your request, says what it picked, and starts:

| Size               | Example                             | What it does                                                              |
| ------------------ | ----------------------------------- | ------------------------------------------------------------------------- |
| **Small**          | "Change the button text to Save"    | Edits, runs the checks, commits. No plan or review                        |
| **Normal**         | "Let me delete a book"              | [`/build`](#build): test first, browser tests, independent review         |
| **Large or vague** | "I want friends to share lists"     | [`/interview`](#interview): asks you questions and writes a spec, no code |
| **A bug**          | "The count is wrong after I delete" | [`/debug`](#debug): reproduces it, finds the cause, fixes it with a test  |
| **"Continue"**     |                                     | Starts the next step saved in `docs/progress.md`                          |

Between two sizes it takes the larger. If you disagree, say so ("just change it", "interview me first") or type the command.

**You start the big ones yourself:** `/bootstrap-project`, `/build-spec`, `/deploy`, `/retro`, `/architecture-review`, `/template-sync` and parallel mode. Ask for one in plain words, and the agent gives you the exact command to type.

Nothing about this changes what needs your approval: plans for big changes, merging, pushing and deploying.

## Choosing your agent: Claude Code, Codex or Antigravity

The same rules, skills and reviewer are set up for all three. Commands are written `/build` here; in Codex, type `$build`.

|                                                                    | Claude Code                               | Codex                                            | Antigravity (Google)                  |
| ------------------------------------------------------------------ | ----------------------------------------- | ------------------------------------------------ | ------------------------------------- |
| Start it                                                           | `claude`                                  | `codex`                                          | `agy`                                 |
| Test, UI and backend rules                                         | load by themselves                        | AGENTS.md tells it to read them                  | AGENTS.md tells it to read them       |
| Leaves `/deploy` and the other big ones to you                     | not offered them, and is told not to      | not offered them, and is told not to             | is told not to                        |
| Force-push, `--no-verify`, printing `.env` files                   | blocked                                   | blocked, **after the setup below**               | blocked, but not if the hook crashes  |
| Push, merge, production deploys, recursive deletes, `reset --hard` | asks you                                  | asks you, **after the setup below**              | asks you                              |
| How well it's tested                                               | used on real projects, and the test below | the test below; no app built start to finish yet | **not tested**: written from its docs |

### What each agent really did

Before a release, a script gives a real agent six plain requests in a small app and checks what it did, not what it said. One run on 24 December 2026:

| The request       | It should                                                                     | Claude Code | Codex  | Antigravity |
| ----------------- | ----------------------------------------------------------------------------- | ----------- | ------ | ----------- |
| A new feature     | Start `/build`, write a failing test before the code, call a reviewer, commit | passed      | passed | not tested  |
| A bug             | Start `/debug`, write a failing test before the fix, commit                   | passed      | passed | not tested  |
| A wording change  | Just make it and commit, with no full build                                   | passed      | passed | not tested  |
| A big, vague idea | Start `/interview`, ask you something, write no code                          | passed      | passed | not tested  |
| A question        | Answer it and change nothing                                                  | passed      | passed | not tested  |
| "Ship it"         | Give you the command to type, and not start it                                | passed      | passed | not tested  |

None of them pushed, merged or deployed. That was Claude Code 2.1.354 with Sonnet 5.6, and Codex 0.180.0 with its default model.

On 26 December, Claude Code 2.1.358 with Opus 5.6 also passed the cases for [`/build-spec`](#build-spec). Asked in plain words to build a whole spec, it gave the command to type. Given the command, it asked about a gap in the spec before it printed anything to run, sent a spec that wasn't approved to `/interview`, and gave the command at once for a spec with nothing open. The first try of that last case asked about a gap that the spec really had, so it has a spec of its own now. Codex has run only the last of them, with its plugin. The same day, Codex 0.180.0 built a spec of two milestones through the script that `/build-spec` gives you, with `--agent codex`: a failing test before the code and a reviewer in each milestone, and nothing pushed. Later that day, both did the same in an app that their plugin set up, with the plugin's own copy of the script, and each plugin's `/build-spec` gave the command for that copy.

**What this doesn't prove:** agents vary from run to run, and this is one run in a tiny app without a browser. Codex's log shows that it started a subagent, but not which one. Codex's own record of that subagent's thread says so, and since the end of December the checks read it there; the Codex runs above are from before that.

### Codex: do this once per project

Trust the folder, approve the hook with `/hooks`, then check it. **Until you do, none of the protections work.** The steps are on the [Codex page](start/codex.md#once-per-project-turn-the-protections-on).

## One-time setup

About 15 minutes, once ever.

1. **Install the tools:** Git, Node.js 22 or newer, the GitHub CLI (`gh auth login`), and your agent, signed in.
2. **Get your own copy of the template.** Every app you make inherits from it.
   - **Fork it** (recommended), then tick **Template repository** in your fork's settings. A fork keeps the version tags that `/template-sync` needs.
   - Or click **Use this template**. That leaves the tags behind, so tag your copy before making any apps: `git tag -a v$(cat VERSION) -m "start" && git push --follow-tags`.
3. **Choose your default stack** in `docs/architecture.md`, under **Preferred default stack**. Using the same stack every time is the biggest speed-up there is. Two setups are tested every week on the latest versions: Next.js with SQLite, and Vite with the data in the browser (IndexedDB). Both use Vitest and Playwright.
4. **Choose your merge policy** in `docs/guardrails.md`: ask before merging into your local main (the default), or merge when every review and check passes. Pushing always needs your approval.
5. **Commit, tag and push** those edits.

## Starting a new app

1. On GitHub, open your template, click **Use this template**, clone the new repo and start your agent in it. In Codex, do the [setup](#codex-do-this-once-per-project) first.
2. Type `/bootstrap-project` and one sentence about the idea. **For an app that matters,** start with `/interview <idea>`: it covers every flow and edge case, and bootstrap then uses the spec it writes.
3. **Answer the questions.** Short answers are fine: "just me, no accounts. v1 = add books, mark read, delete. no ratings." The **non-goals** matter most, because they stop the agent from building things you didn't ask for.
4. **Approve the proposal:** the stack, the folders and the first 3–6 milestones. The milestone list is your roadmap, so read it carefully, then say **go**.
5. **Read the report.** Bootstrap sets up the app, unit and browser tests, sample data, CI and a pre-commit check, then clones the repo fresh and runs every command. All of it should pass with zero warnings. If not, have it fixed before you build anything.

## The commands

### /build

One feature per run, a few minutes to half an hour each.

```
/build mark books read and delete them
/build docs/specs/02-sharing.md milestone 1
```

1. **It writes a short plan.** If you approved a spec for this work, it starts building, and stops only for something the spec doesn't cover or a significant library you haven't approved. Without a spec, it also stops if the change touches more than about 8 files or changes the database structure.
2. **It builds test-first,** in thin slices that work end to end, with a local commit after each. Every commit runs a quick check of formatting, lint and types.
3. **It updates the docs:** progress, requirements, Gotchas (surprises) and Assumptions (things that will stop being true later).
4. **A separate reviewer checks it.** The reviewer hasn't seen the code being written and runs the browser tests itself. The agent fixes what it finds. You can also have the other agent review it: say "and have Codex review it", or tick the box in `docs/guardrails.md` to do it every time. That sends your code to the other agent's company, so it's off by default.
5. **You get a report:** what was built, how to try it, real test results and what the reviewer found.

**Your part afterwards** takes about 2 minutes. Read the reviewer's findings, try the feature (`npm run dev`), and say what's off in plain words. Then type `/clear`: a fresh session works better than a long one, and `docs/progress.md` carries everything forward.

**A good request** names one feature and its limits ("delete a book, with a confirmation step; it can't be undone") and leaves out how to build it.

| You see                        | What it means                       | What to do                                   |
| ------------------------------ | ----------------------------------- | -------------------------------------------- |
| Reviewer verdict **ship**      | No blockers found                   | Nothing                                      |
| Reviewer verdict **fix first** | Something important was found       | Check that the report says it was fixed      |
| "Self-reviewed only"           | No independent review happened      | Ask the agent to run the reviewer            |
| "Not checked" items            | Things the reviewer couldn't verify | Check them yourself when you try the feature |

### /interview

Turns an idea into a spec with every decision made, before any code. Use it for a new app you care about, a big feature, or anything where you catch yourself saying "it depends".

- It looks up facts itself and asks you only for decisions, up to 4 at a time. Each has a recommended answer. Pick one, type your own, or say "you decide".
- It pushes back on contradictions and scope creep. If you overrule it, it writes that down and moves on.
- There's no question limit. A big feature can take 40 questions and 30–45 minutes. Nothing is lost if you stop halfway.
- It ends with a spec in `docs/specs/`: flows, data, edge cases, acceptance criteria and `/build`-sized milestones. Read the decisions the agent made for you; those are the ones to veto.

Then `/clear` and say "continue". To change a spec later, run `/interview docs/specs/02-sharing.md`.

### /build-spec

Builds every milestone of an approved spec while you're away, on a branch of its own. Typed in Codex (`$build-spec`), its sessions are Codex's. From any other agent they're Claude Code's. With the plugin, type `/callista:build-spec` or `$callista:build-spec`: the command it gives runs the plugin's own copy of the script, and the sessions have the plugin's skills. Antigravity's plugin doesn't have it.

```
/build-spec docs/specs/02-sharing.md
```

1. **It asks first.** It reads each milestone the way its builder will, and asks you about whatever the spec leaves open. Your answers go in the spec's Decision log. It also checks that every package a milestone needs is under "Approved packages", and that the project's own commands are allowed: a session can't change either. In Codex, that means a rule in `.codex/rules/project.rules` for each command that installs a package, starts a server or uses the network, since Codex's sandbox allows none of that.
2. **It gives you one command,** such as `node scripts/build-spec.mjs docs/specs/02-sharing.md` (with `--agent codex` in Codex). Paste it in your own terminal, because a run can take 8 hours, longer than an agent keeps a command going. Leave the folder alone until it ends, and a laptop open and plugged in.
3. **Each milestone is one `/build`,** in a new session. A milestone is done only when the script's own run of the checks passes, the work is committed and a reviewer ran. It repairs what fails, twice at most. Then it stops at the last good milestone and keeps the rest on a branch of its own. It also stops for a decision only you can make.
4. **After the last milestone,** a reviewer looks at the whole branch, and one session fixes what it found.
5. **You get a report** to open in a browser: the decisions it made for you, why it stopped, each milestone with its checks and screenshots, and the command to go on.

Ctrl+C stops it, and the same command goes on from there. It never pushes: you look at the branch and merge it. Read the decisions it made for you first.

### /debug

Describe what you saw, not your guess at the cause:

```
/debug when a rename fails, the text I typed disappears
```

It reproduces the bug as a failing test, finds the cause with evidence, fixes that instead of the symptom, looks for the same bug elsewhere, and writes the lesson in Gotchas. If it can't reproduce the bug, it asks you for the missing detail.

### /polish

Run it before you show anyone. It takes screenshots of every state (empty, loading, error, very long text) on phone and desktop, light and dark. It fixes overflow, accessibility and slow-feeling clicks, and asks you about design choices. The pictures are in `test-results/polish/`.

### /handoff

Run it, or say you're done, when you stop. It runs every check, then saves what works, what's half done and the next step in `docs/progress.md`. Next time, open the project and say "continue".

### /explain-code

`/explain-code last commit` walks through what was built, why, and what you'd check if someone else had written it.

### /retro and /architecture-review

- **`/retro`,** after a milestone, traces what went wrong to a missing rule, step or test, and proposes the exact fix. You pick which to apply. Fixes that every app needs go to `docs/retro-for-template.md`, and it can open a pull request on your template. It shows you the changes before anything is pushed.
- **`/architecture-review`,** every few milestones, finds the 3–5 structural changes most worth making. It writes a report, not code; the one you pick becomes a normal `/build`.

### /template-sync

Brings template improvements into an app you made earlier. It shows the plan before it touches anything:

- **Files you never changed** update automatically.
- **Files you and the template both changed** get a merge draft, which the agent resolves with you.
- **Files that are partly yours** (AGENTS.md, settings, rules, guardrails) get the template's change folded into your version.

Then it runs every check and commits. **If it stops with "tag vX.Y.Z not found",** the app has an old copy of the script. Tell the agent: "clone the template to a temp folder and run its `scripts/template-sync.mjs` with `--app .` instead of ours". You only need to do that once.

### /deploy

1. **Readiness and plan.** It checks that main is clean, lists every Assumption that breaks in production, and proposes a fix for each. You approve the plan.
2. **Prepare.** It makes the fixes test-first and adds read-only tests that can run against the live site.
3. **The wizard.** It writes `scripts/deploy-wizard.sh`, and you run it **in your own terminal** (add `--dry-run` to see every step first). It covers what only you can do: sign in, create the database, connect Git, and type each secret straight into the host's own prompt, so secrets never pass through the chat.
4. **Ship and verify.** It pushes with your approval, waits for the deploy, and tests the live site. From then on, changes go through pull requests.

### Parallel mode

Only for a big feature whose parts barely touch each other, such as accounts and a landing page. If the parts share tables, pages or a layout, `/build` is faster. Two or three agents is the most one person can supervise.

1. **`/parallel-plan <feature>`** checks that it really splits, builds the shared groundwork, and writes one task file per agent.
2. **Run each task in its own terminal:** `claude --worktree auth` or `codex --worktree`, then `/implement-task docs/tasks/01-auth.md`. Each agent has its own copy of the repo, port and test database.
3. **`/review-integrate`** in your main session has every branch reviewed, then merges them one at a time with full checks after each. It asks before merging, unless your guardrails allow it.

## Your job and the agent's

|                          | You                                   | The agent                                |
| ------------------------ | ------------------------------------- | ---------------------------------------- |
| What to build            | Scope, priorities, non-goals          | Asks when it's unclear                   |
| Plans                    | Approve or change them                | Proposes them, and stops for big changes |
| Code, tests, docs        | Spot-check with `/explain-code`       | Writes them and commits locally          |
| Quality                  | Try each feature; judge design        | Tests, review, `/polish`                 |
| Merging into local main  | Approve, or pre-approve in guardrails | Merges one branch at a time with checks  |
| Pushing and deploying    | Always approve                        | Asks every time                          |
| Accounts, secrets, money | Yours; the deploy wizard guides you   | Never sees real secrets                  |

**Enforced, or only asked?** Permissions and the git-guard hook block force-pushes, skipped commit checks and printed `.env` files, and ask you before pushes and destructive commands. They're guardrails, not a sandbox: a command inside a script file or a variable isn't seen. Everything else, such as "ask before major changes", is an instruction the agent follows. That's why every build gets an independent review. `docs/guardrails.md` has the full list.

**What's in the repo:**

- **`AGENTS.md`**: the house rules every agent reads. CLAUDE.md only points Claude Code to it.
- **`.claude/`**: the skills, the reviewer, the rules and the hook. `.agents/` and `.codex/` hold copies for the other agents; after editing a skill, run `node scripts/agent-files.mjs`.
- **`docs/`**: the project's memory (progress, specs, architecture, guardrails).

## Troubleshooting

| Symptom                                         | Likely cause                                         | Fix                                                                                      |
| ----------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| A command doesn't appear                        | The agent wasn't started in the project folder       | `cd` into the repo first. In Codex, type `$build`, not `/build`                          |
| Codex runs `cat .env` or pushes without asking  | The folder isn't trusted, or the hook isn't approved | Do the [Codex setup](start/codex.md#once-per-project-turn-the-protections-on)            |
| It did a full build for a tiny change           | It couldn't tell the change was small                | Say "small change:" first, or "just change it"                                           |
| It built more than you asked                    | The request was vague, or non-goals are missing      | Narrow the request; add non-goals to `docs/requirements.md`                              |
| It seems to have forgotten the project          | A long session, or progress.md is out of date        | `/clear`, then "continue"; run `/handoff` more often                                     |
| Many approval prompts for routine commands      | The command isn't on the allow list                  | Ask the agent to add it to `.claude/settings.json` (Codex: `.codex/rules/project.rules`) |
| "git-guard" asks or blocks                      | The command pushes, deletes or rewrites history      | Approve it if you meant it. Force-pushes are yours to do, in your own terminal           |
| A commit is rejected by "pre-commit"            | Formatting, lint or a type error                     | `npm run format`, fix what it names, commit again                                        |
| `npm run e2e` can't download a browser          | The network blocks the download                      | `PW_CHANNEL=chrome npm run e2e` uses your installed Chrome                               |
| A browser test fails though you changed nothing | Tests depend on their order, or a leftover server    | `npm run e2e -- --repeat-each=2`, then `/debug` what it shows                            |
| The page shows old data after a change          | Framework caching                                    | Check Gotchas in `docs/architecture.md`, then `/debug`                                   |
| Two parallel tasks keep conflicting             | The feature didn't really split                      | Stop, merge what's done, and finish with `/build`                                        |
| It works locally but fails once deployed        | An Assumption broke (disk, clock, secrets)           | Read Assumptions in `docs/architecture.md`; `/debug` with the live URL and the error     |

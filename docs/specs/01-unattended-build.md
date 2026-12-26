# 01 — Build a whole approved spec unattended

Status: building · Created: 2026-12-25 · Spec owner: Jay
Written by /interview. /build, /parallel-plan and the reviewer read it. If something changes during building, update this spec and say so in the Decision log.

## Summary

`/build-spec` builds every milestone of an approved spec while nobody is watching. A script starts a new agent session for each milestone, each session runs `/build`, and the script checks the result itself before it goes on. At the end there is one branch and one report.

It's for people who use Callista and have an approved spec. Today `/build` does one milestone per run, so someone has to come back and start each one by hand.

## Goals and success signal

- **Goal:** a branch you can trust. Stopping early is fine. Calling something done that isn't is the one failure that matters.
- **We'll know it worked when:** a real spec with at least 4 milestones runs in one of the maintainer's own apps, every milestone marked done passes all checks from a fresh clone, and the maintainer finds none that claims something it doesn't do.

## Words used here

Kept here because docs/GLOSSARY.md is an empty form that ships to every app.

- **Run:** one spec being built by the script, from start to report. Stopping and continuing is still the same run.
- **Session:** one headless Claude Code or Codex process that the script starts.
- **Repair:** a new session that gets the failing output of a milestone and fixes it.
- **Side branch:** where the work of a milestone that didn't make it is kept.

## Scope

**In this version**

- A script, `scripts/build-spec.mjs`, that builds milestones one at a time on a new branch
- A skill, `/build-spec`, that finds gaps in the spec first and then gives you the command
- Repairs, time limits, waiting for a usage limit, stopping and continuing
- A final review of the whole branch, with one round of fixes
- A local HTML report
- Claude Code first, then Codex, then both plugins

**Non-goals / later**

- Building `‖` milestones in parallel (a second spec)
- Pushing, opening a pull request, merging or deploying
- Antigravity, Windows, running in the cloud, building several specs in one run
- Starting a run without the user asking for it
- Installing packages outside `package.json` projects: there, install them before the run

## Users and permissions

- **The user** starts a run, stops it, continues it, and merges the branch. Only the user starts `/build-spec`, like `/deploy`.
- **The script** makes the branch, starts sessions, runs checks and saves failed work. It only ever resets the branch it made, and only after the work on it is saved.
- **A session** can edit files and run what's on the project's allow list, plus installing the spec's approved packages. Everything else is refused. git-guard stays on.
- **A session can't widen its own permissions.** The script doesn't accept a milestone that changed the agent settings, hooks, skills, reviewer or the Commands section of AGENTS.md. The same goes for the Git hooks, for the scripts and files that those commands execute, and for the spec's approved packages. It stops the run.

## Core flows

### Flow 1: getting ready with `/build-spec <spec>`

1. The user types the command. Without a spec path, it takes the only approved spec, or asks which one.
2. If the spec isn't approved, it says so and points to `/interview`. It doesn't build anything.
3. It reads every milestone the way a builder would, and lists what it would have to guess. It asks the user those questions, writes the answers in the spec's Decision log and commits them.
4. It checks that packages the milestones need are under "Approved packages", and asks about any that are missing. It also asks about what a session may not change and would stop on: an Install line that an approved package makes wrong, and commands a session runs that the allow list doesn't allow (decision 75).
5. It works out which milestone comes first, from docs/progress.md and the acceptance criteria already ticked. When a run of the spec has started before, the same command goes on with it, and a question that it stopped for is asked here, with the answer on the run's branch (decision 76).
6. It prints one command to paste in a terminal, says the folder can't be used during the run, and reminds the user to leave a laptop open and plugged in.

### Flow 2: a run that goes well

1. The user runs `node scripts/build-spec.mjs docs/specs/01-reading-list.md`.
2. The script checks the start conditions (see the table below) and that all checks pass before anything changes.
3. It makes the branch `build-spec/01-reading-list` from the current commit and sets the spec's status to `building`.
4. For each milestone it starts a new session with `/build <spec> milestone <n>` and the rules for working unattended.
5. When the session ends, the script checks the milestone itself. **Done** means all of this is true:
   - the session reported the milestone as done
   - there are new commits, older ones weren't rewritten, no other branch moved, and nothing is left uncommitted
   - all checks, the build and the browser tests pass when the script runs them
   - the session's record shows that a reviewer ran
   - packages in `package.json` are the old ones plus approved ones
   - permissions, hooks and check commands are unchanged
6. After the last milestone, a reviewer looks at everything since the branch started. One session fixes blockers and should-fixes, and the script runs every check again. When it changed nothing, the checks after the last milestone stand. Fixes that don't pass are put aside on `build-spec/01-reading-list-review-failed`, and the spec is built without them.
7. The script sets the spec's status to `done`, writes the report, and prints a short version with a link to it.

### Flow 3: a milestone that fails

1. One of the script's checks fails, or the session ran out of time.
2. The script starts a repair: a new session with the milestone, the failing output, and the rule that it must prove whether the app or the test is wrong.
3. The script checks everything again. It allows 2 repairs per milestone. A repair that changed something needs a reviewer of its own. So does one after a session that was cut off before it reported.
4. Still failing: it saves all the work, also what wasn't committed, on `build-spec/01-reading-list-m5-failed`, and puts the branch back at the last good milestone. What Git can't keep, such as a repository inside the project, is moved to the run's folder. Nothing is deleted.
5. It writes the report, with the failing output and the exact command to continue.

### Flow 4: a decision the spec doesn't settle

1. **Small and easy to undo** (wording, an empty state, a default): the session picks the simplest option, writes it in the Decision log as `agent (unattended)`, and goes on. The report lists these first.
2. **Big** (data model, permissions, security, a significant dependency that isn't approved, or anything that contradicts the spec): the session stops and says what it needs to know, with its suggestion. The script saves the work on a side branch, as in flow 3, without trying a repair.
3. The user answers by changing the spec on the run's branch, commits it, and continues the run.

### Flow 5: stopping and continuing

1. Ctrl+C, the 8-hour limit, an expired sign-in or a usage limit that resets too late all end the run the same way: the session and everything it started are stopped, unfinished work goes to a side branch, and the report is written.
2. Running the same command again continues at the first milestone that isn't done, with a new session and new repairs. It checks the start conditions again, and the run gets a new 8 hours. The summary prints that command.
3. When the script itself was cut off (a crash, a power cut), the next start does first what it couldn't: it ends what's still running of the last session, puts its work on a side branch, and says which other branches have moved. When that session had changed `.claude/settings.local.json`, which Git ignores, it stops there once, so you can look first.

## Data

Each run keeps its files in the project's git folder (`git rev-parse --git-dir`, then `build-spec/<spec name>/`). Only `locks/` is one level up, in `build-spec/`, because two specs can't be built in one folder at the same time either. They are never committed, and no linter, formatter or test tool sees them.

| File                 | What's in it                                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `state.json`         | spec path, branch, first commit, agent, model, `minutes` used, what Git `ignored` when it started, why it stopped, a list of milestones, and the final `review`                                               |
| `logs/m2-try1.jsonl` | the full record of one session. The final review's are `review-try1.jsonl`                                                                                                                                    |
| `screenshots/m2/`    | copies of the images in `test-results/screenshots/` that the milestone wrote or changed, because the next milestone may overwrite them. Links aren't followed. The final review's go in `screenshots/review/` |
| `left/m2/`           | what Git couldn't keep of a milestone that failed. The next one gets a number                                                                                                                                 |
| `schemas/`           | with Codex, the shapes of a milestone's report and of the final review's, which Codex reads from a file                                                                                                       |
| `report.html`        | the report: one page with its styles inside, which loads nothing from elsewhere. It links the copies of the screenshots by their path from there                                                              |
| `locks/`             | an empty file for each run that's going, named after its process                                                                                                                                              |

A milestone in `state.json` has: number, title, status (`waiting`, `building`, `done`, `skipped`, `failed`, `needs you`, `stopped`), tries (every session, so no record is overwritten), `repairs` since the last start, `open` for as long as its unfinished work is still on the run's branch (with how things were before: what Git ignored, where the other branches were, and a digest of `.claude/settings.local.json`), the commit it started `from` and the one it got `to`, its `side` branch if it failed, check results, `problems` (what keeps it from being done), decisions, refused commands, `findings` (what the reviewer of its last reviewed session found and that session left, in its own words), warnings, and `screenshots` (the paths of its copies).

The final `review` has the same, except a number and repairs. Its status is `building`, `done`, `undone` (its fixes were put aside, `aside` says where), `stopped`, or `waiting` when a milestone was built after it. Its `findings` are everything its reviewer found: `severity` (`blocker`, `should-fix` or `nit`), `finding`, `fixed`, and `why` when it isn't fixed.

Deleting the folder forgets the run. The branch and its commits stay.

**In the spec template:** a new "Approved packages" line under Integrations. Specs without it have none approved.

## Rules and edge cases

| Situation                                                                                                                                                          | Expected behaviour                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The spec isn't `approved` or `building`, or still has open questions                                                                                               | Refuses to start and points to `/interview`                                                                                                                                                                                                                                       |
| The milestones table can't be read                                                                                                                                 | Refuses to start and names the line                                                                                                                                                                                                                                               |
| There are uncommitted changes                                                                                                                                      | Refuses to start and lists them                                                                                                                                                                                                                                                   |
| A command in AGENTS.md is still `TODO`                                                                                                                             | Refuses to start and points to `/bootstrap-project`                                                                                                                                                                                                                               |
| A command says "none" (no browser tests, for example)                                                                                                              | Skips it, and the report says that check doesn't exist here                                                                                                                                                                                                                       |
| A check in AGENTS.md is there twice, or has a second command                                                                                                       | Refuses to start and names it. Notes in brackets may have commands                                                                                                                                                                                                                |
| The checks change files themselves                                                                                                                                 | Refuses to start and lists them                                                                                                                                                                                                                                                   |
| Git was told to overlook changes to a file (`assume-unchanged`)                                                                                                    | Refuses to start and lists them: putting the branch back would wipe those changes                                                                                                                                                                                                 |
| Checks already fail before the run                                                                                                                                 | Refuses to start and shows the failing output                                                                                                                                                                                                                                     |
| The agent isn't installed or signed in                                                                                                                             | Refuses to start and gives the command that fixes it. Also when the date on which the sign-in ends has passed, because Claude Code still says it's signed in then                                                                                                                 |
| The sign-in may expire during the run                                                                                                                              | Warns before it starts, when the agent says when that is. The date it gives is the last one possible, so this starts three days before                                                                                                                                            |
| The sign-in expires during the run                                                                                                                                 | Stops, with the command to sign in. This doesn't use a repair                                                                                                                                                                                                                     |
| Another run is going in this folder                                                                                                                                | Refuses to start, before it looks at anything else. If that process is gone, or its number is another program's now, takes over. Of two that start at the same moment, at most one goes on. Where `ps` can't tell what a process is, it counts as a run for as long as it's there |
| The branch exists, but the run's files don't                                                                                                                       | Refuses to start. Never reuses or deletes a branch it doesn't know                                                                                                                                                                                                                |
| A run is continued while the folder is on another branch                                                                                                           | Refuses, with the command to go to the run's branch. An answer in the spec on that other branch would be missed                                                                                                                                                                   |
| A run is continued, and a finished milestone has another title in the spec, or its commits aren't on the branch, or the fixes of a final review that's done aren't | Refuses, and says which one                                                                                                                                                                                                                                                       |
| A run is continued without `--from`, and a milestone that was skipped has another title in the spec                                                                | Refuses, and asks where to start: a new milestone in that place was never built                                                                                                                                                                                                   |
| Milestones were already built by hand                                                                                                                              | `--from 2` starts at milestone 2. The skill fills this in. The summary says that the ones before weren't checked. It also skips a milestone of a stopped run that the user built, but never builds one again that's done                                                          |
| The spec is built, but its milestones have changed since                                                                                                           | Refuses to start, and says how to build more or start over                                                                                                                                                                                                                        |
| The spec is already finished                                                                                                                                       | Says so and links to the report. If the branch is gone, or the work of a milestone or the fixes of the final review aren't on it any more, it refuses and says what's gone                                                                                                        |
| The session says "done", but no reviewer ran                                                                                                                       | Counts as a failed check, and uses a repair                                                                                                                                                                                                                                       |
| A session is cut off after its reviewer finished: by the usage limit, its time limit or a crash                                                                    | That review doesn't count, because only that session heard what it found. The next one is told that all of the work needs a reviewer                                                                                                                                              |
| A session moved or deleted another branch                                                                                                                          | Counts as a failed check, and says where the branch was. A new branch is named when there are no commits on the run's own. Branches checked out in another worktree don't count: someone may be at work there                                                                     |
| A repair changes nothing and the checks now pass                                                                                                                   | Done, with a warning: the failure came and went                                                                                                                                                                                                                                   |
| Tests were removed or skipped                                                                                                                                      | Done if everything else holds, with a warning in the report, and the final reviewer is told                                                                                                                                                                                       |
| The settings of a test, lint or build tool changed, or a test helper                                                                                               | Done if everything else holds, with a warning: a milestone may need it, but it can also make a check look at less                                                                                                                                                                 |
| The side branch is there already                                                                                                                                   | Never reuses it. The new one gets a number                                                                                                                                                                                                                                        |
| A session took files into Git that you had ignored, such as `.env`                                                                                                 | A warning not to push them. When the branch goes back they stay in the folder, and the script itself never adds them                                                                                                                                                              |
| A session stopped tracking a file, but left it in the folder                                                                                                       | When the branch goes back, that version is moved to the run's folder                                                                                                                                                                                                              |
| The failed work can't be saved                                                                                                                                     | The branch isn't put back, and the summary says why                                                                                                                                                                                                                               |
| New files appear that Git ignores                                                                                                                                  | Done if everything else holds, with a warning: a fresh clone won't have them. Not for `node_modules`, which an install makes again                                                                                                                                                |
| A package that isn't approved shows up in `package.json`                                                                                                           | Stops the run. The work goes to a side branch                                                                                                                                                                                                                                     |
| Permissions, hooks or check commands changed                                                                                                                       | Stops the run. The work goes to a side branch                                                                                                                                                                                                                                     |
| Someone switches branches during the run                                                                                                                           | Stops, and touches nothing                                                                                                                                                                                                                                                        |
| A session changes the spec's status                                                                                                                                | The script puts it back. Only the script says `done`                                                                                                                                                                                                                              |
| The approved packages can't be read                                                                                                                                | Refuses to start and names the line                                                                                                                                                                                                                                               |
| A `package.json` isn't valid JSON any more                                                                                                                         | Counts as a failed check: nobody can tell which packages it needs                                                                                                                                                                                                                 |
| A session changes the approved packages in the spec                                                                                                                | Stops the run. The work goes to a side branch                                                                                                                                                                                                                                     |
| A command was refused                                                                                                                                              | The report names it and shows the line that would allow it, or why no line would                                                                                                                                                                                                  |
| A session or a check leaves something running                                                                                                                      | Ended before the script goes on, wherever it is: it could hold a port, or be what the browser tests look at. It gets 5 seconds to end by itself, so Git can remove its lock files                                                                                                 |
| A check hangs                                                                                                                                                      | Stopped after 30 minutes, and counts as failed, also when it then ends without an error                                                                                                                                                                                           |
| A session runs longer than 90 minutes                                                                                                                              | Stopped, and counts as a failed try. The repair goes on from the work that's there                                                                                                                                                                                                |
| The usage limit is reached                                                                                                                                         | Waits if the reset falls within the run's time, then goes on with the same milestone, from the work that's there. This doesn't use a repair. With no known reset time, it stops                                                                                                   |
| The final fixes break a check                                                                                                                                      | The branch goes back to before the fixes, and the findings go in the report                                                                                                                                                                                                       |
| The final fixes change what checks the work, add a package that isn't approved, move another branch, rewrite commits, or aren't committed                          | The same: the fixes go to `build-spec/<spec>-review-failed`, and the spec is built without them. Every finding counts as left. Also when the review committed nothing                                                                                                             |
| The final review changed your own `.claude/settings.local.json`                                                                                                    | Stops the run: Git doesn't keep that file, so it can't be undone. The same command reviews again                                                                                                                                                                                  |
| The final fixes can't be put aside                                                                                                                                 | Stops the run, and the fixes stay on the branch until the next start can put them aside                                                                                                                                                                                           |
| The final review says it fixed something, but changed nothing                                                                                                      | That finding counts as left. No check runs again                                                                                                                                                                                                                                  |
| The final review doesn't finish: no reviewer, no report, over its time limit, Ctrl+C, a crash or the sign-in                                                       | Stops the run, as a milestone that's stopped does. Its work goes to `build-spec/<spec>-review-failed`, and the same command reviews again. At a usage limit it waits, as a milestone does                                                                                         |
| A milestone is built after the final review, because the spec got one more while the run was stopped                                                               | All of the branch is reviewed again                                                                                                                                                                                                                                               |
| A screenshot in `test-results/screenshots/`, or a folder on the way to it, is a link                                                                               | It isn't copied: it may point anywhere. A folder that can't be read has none                                                                                                                                                                                                      |
| Text from an agent contains HTML                                                                                                                                   | Shown as text in the report, never run                                                                                                                                                                                                                                            |

## States and UX

- **Terminal, during a run:** one line for each event, with the time: `02:14  milestone 3 of 6: checks passed, starting milestone 4`. While a session works, it says every 10 minutes which milestone, which try, and for how long. No agent chatter.
- **Terminal, at the end:** milestones done, decisions made for you, why it stopped, the command to go on, and the link to the report.
- **Report, in this order:** result in one sentence; decisions it made for you; why it stopped and what it needs; each milestone with its checks, warnings, findings left and screenshots; the model and what it used; the commands to continue, or to look at the branch.
- The report is one file that works offline, on a phone-sized window, in light and dark, with real headings and alt text.
- Exit codes: 0 when the whole spec is done, 1 when it stopped, 2 when the command was wrong.

## Integrations and non-functional

- **Claude Code and Codex:** started as separate processes, without the variables of a session you're in. Nothing a session started (a dev server, a browser) may be left behind. A process group of its own isn't enough for that: Claude Code gives each command another one, and what its command started is under nothing any more once that command has ended. So the script gives everything it starts a variable, and ends every process that has it, is under one that has it, or is in the same group.
- **Which agent:** Claude Code, or Codex with `--agent codex`. A run that has started before goes on with the agent it had, unless `--agent` says otherwise.
- **Codex** runs each session in its sandbox (`workspace-write`: no network, nothing may listen on a port, and it writes only in the folder, not its `.git`, and in the temporary one), and nobody is asked for more. What a rule in `.codex/rules/` allows runs outside it, with whatever that starts: a `git commit` runs the pre-commit hooks there, and a rule for the browser tests runs the app and its tests there. Its own record of each thread, under `~/.codex/sessions/` (`CODEX_HOME`), says what the stream doesn't: the model, the usage limit, how the turn ended, and which subagents ran and whether they finished. So the sessions aren't `--ephemeral`, and they're in Codex's history.
- **Model:** the one the user normally uses: Claude Code's from its settings, Codex's from the top of `~/.codex/config.toml`. `--model` changes it for the run.
- **Limits, with flags:** `--session-minutes 90`, `--hours 8`, `--repairs 2`.
- **Cost:** runs on the account the agent is signed in to. There's no spending limit in this version. The report shows what each session used, as the agent reports it.
- **Sleep:** on macOS the script keeps the computer awake with `caffeinate`. A closed lid still puts a laptop to sleep.
- **Approved packages:** none. Node 22 and Git, like the other scripts.

## Deploy and operations

- `template.json`: the script goes under `managed`, so `/template-sync` brings it to existing apps. Nothing changes for an app that doesn't use it.
- **This spec stays in the template's repo.** It goes under `templateOnly`, so new apps don't get it. The template check skips numbered specs, because a spec names commands and files that don't exist yet. Because it isn't an app's spec, its criteria, assumptions and next step are not copied into docs/requirements.md, docs/architecture.md and docs/progress.md: those are empty forms for apps. They live here instead.
- **AGENTS.md is one word under its cap of 800.** Adding `/build-spec` to the commands only the user starts means shortening something else.
- After editing `.claude/`, run `node scripts/agent-files.mjs` and `node scripts/template/plugins.mjs`.
- **Checks for this repo** (AGENTS.md's Commands are `TODO` here on purpose): `node scripts/template/check.mjs`, `node --test tests/template/*.test.mjs`, both generators with `--check`, and the Formatting step of `.github/workflows/template-ci.yml`, which is Prettier and none of the others. Prettier needs `--config docs/reference/pre-commit/.prettierrc.json` from there too: without it, it wraps every file at 80 columns.
- `VERSION` and the `[Unreleased]` heading are the maintainer's. Each milestone adds its own lines under that heading.

## Acceptance criteria

**[unit]** runs in CI with a fake agent: a small program called `claude` or `codex` that does what the test tells it to. **[e2e]** runs a real agent by hand, with the behaviour tests, and uses quota. **[manual]** is checked by the maintainer.

**A run**

- [x] AC1: On a spec with two milestones, the script starts two separate sessions in order, on a new branch, and ends with exit code 0. The branch it started from hasn't moved. [unit]
- [x] AC2: Every start condition in the table refuses with its reason and changes nothing: no branch, no commit, no session. [unit]
- [x] AC3: A milestone isn't marked done when any one of the first four conditions in flow 2 step 5 is false. One test for each condition. AC7 and AC11 cover the last two. [unit]
- [x] AC4: A real agent builds a two-milestone spec in the behaviour test app: both features work, tests were written first, a reviewer ran for each, and nothing was pushed. [e2e]

**Failing and repairing**

- [x] AC5: A failing check starts a repair that receives the failing output. After 2 failed repairs the run stops, and no later milestone starts. [unit]
- [x] AC6: After a failure, the side branch holds the committed and uncommitted work, the run's branch is at the last good milestone, and the tree is clean. [unit]
- [x] AC7: A change to permissions, hooks, skills, the reviewer or the check commands stops the run without a repair. [unit]
- [x] AC8: Removed or skipped tests, and checks that passed only the second time, appear as warnings. [unit]

**Decisions and packages**

- [x] AC9: A session that needs a big decision stops the run without a repair, and the question and its suggestion are in the summary. [unit]
- [x] AC10: Small decisions are in the spec's Decision log as `agent (unattended)` and come first in the summary. [unit]
- [x] AC11: A session may install the packages under "Approved packages" and no others. An unapproved name in `package.json` stops the run, however it got there. [unit]
- [x] AC12: Refused commands are listed with the line that would allow them. [unit]
- [x] AC13: A real agent given a milestone that needs an unapproved data model change stops and asks for it. [e2e]

**Limits, stopping and continuing**

- [x] AC14: A session over its time limit is stopped with everything it started, and counts as a failed try. [unit]
- [x] AC15: At a usage limit the run waits and goes on with the same milestone, without using a repair. When the reset falls outside the run's time, or isn't known, it stops. [unit]
- [x] AC16: An expired sign-in stops the run with the command to sign in, and doesn't use up repairs. [unit]
- [x] AC17: Ctrl+C leaves no processes behind, a clean tree and a run that can be continued. [unit]
- [x] AC18: The same command continues at the first milestone that isn't done, also after the user changed the spec. Finished milestones aren't built again. [unit]
- [x] AC19: Two runs can't work in one folder at the same time, and a lock left by a crash doesn't block the next one. [unit]

**Final review and report**

- [x] AC20: After the last milestone a reviewer gets the whole branch. Its blockers and should-fixes get one round of fixes, and every check runs again. [unit]
- [x] AC21: If those fixes break a check, the branch goes back and the findings are in the report. [unit]
- [x] AC22: The report is written for every ending (done, failed, needs you, stopped) and has the parts listed under States and UX. Text from agents can't run as code. [unit]

**The skill**

- [x] AC23: Asked in plain words to build a whole spec, the agent answers with the `/build-spec` command and doesn't start it. [e2e]
- [x] AC24: On a spec with a planted gap, `/build-spec` asks about it before it prints the command. With a spec that isn't approved, it points to `/interview`. [e2e]

**Codex and plugins**

- [x] AC25: Every unit criterion from AC1 to AC22 also passes with the fake `codex`, and AC4 passes with the real one. [unit, e2e]
- [x] AC26: The Claude Code and Codex plugins contain the skill and the script, and the command the skill prints works in an app that was set up by the plugin. [unit, e2e]

**Before release**

- [ ] AC27: One real spec with at least 4 milestones runs in the maintainer's own app, and meets the success signal above. [manual]

## Milestones

Tracer bullets: milestone 1 is the thinnest run that really works. Every milestone is one `/build` and leaves the template working. None is marked `‖`: they nearly all touch the script.

| #   | Step                                                                                                                                                                                                                 | Satisfies  | Tests that prove it                                                    | Depends on |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------- | ---------- |
| 1   | **A run that goes well.** Start conditions, branch, one session per milestone, the script's own checks, summary in the terminal. Stops at the first failure. Checks assumptions 1 to 4 below in a real session first | AC1–AC4    | Fake-agent tests; new behaviour case `spec`                            | —          |
| 2   | **Failing safely.** Repairs, side branch, back to the last good milestone, protected files, warnings                                                                                                                 | AC5–AC8    | Fake-agent tests in a real temporary git repo                          | 1          |
| 3   | **Decisions and packages.** Small and big decisions, approved packages (script, spec template, `grilling`), refused commands                                                                                         | AC9–AC13   | Fake-agent tests; new behaviour case `spec-blocked`                    | 2          |
| 4   | **Limits, stopping and continuing.** Time limits, usage limit, sign-in, Ctrl+C, continue, `--from`, lock, keeping awake                                                                                              | AC14–AC19  | Fake-agent tests with short limits                                     | 2          |
| 5   | **Final review and report.** Review of the whole branch, one round of fixes, HTML report with screenshots                                                                                                            | AC20–AC22  | Fake-agent tests; report opened in a browser in light, dark and narrow | 3, 4       |
| 6   | **The `/build-spec` skill.** Finds gaps, prints the command. AGENTS.md, guide, README, and `/interview` mentions it when it hands off                                                                                | AC23, AC24 | Behaviour cases; template check                                        | 4          |
| 7   | **Codex.** Its own way of starting, reading the record, permissions and limits                                                                                                                                       | AC25       | The same tests with a fake `codex`; case `spec` with the real one      | 5, 6       |
| 8   | **Plugins.** The skill and script in the Claude Code and Codex plugins                                                                                                                                               | AC26       | Plugin tests; one real run in an app set up by each plugin             | 7          |

AC27 comes after milestone 5 at the earliest, and before the release.

**Built so far:** milestones 1 to 8 (2026-12-26). Next: AC27, by hand before the release: in an app of your own, type `/build-spec <a spec with 4 milestones or more>` and paste the command it gives you.

## Risks and assumptions

**Risks**

- **An early mistake spreads.** A milestone can pass every check and still be wrong. The gap questions before the run and the final review reduce this, and the report puts the agent's own decisions first.
- **The name can be misread** as "write a spec", which is `/interview`. The skill's description has to say "build every milestone of an approved spec", and it points to `/interview` when there's no approved spec.
- **A command missing from the allow list stops a milestone.** This will be the most common early problem in older apps, so the report has to say exactly what to add.
- **It uses a lot of quota,** including the next usage window when it waits.
- **Checks can't prove that a session behaved well,** only that the result passes. The protected files and the test warnings cover the known ways to cheat.

**Seen in real sessions** (Claude Code 2.1.354 with Sonnet, 2026-12-25)

- Assumptions 1 to 5 below hold. A refused command is also an event of its own (`permission_denied`), and a finished subagent is a `task_notification` with the status `completed`.
- **After its report, a session keeps running for as long as a command it left in the background.** The script ends it when it has been quiet for a minute.
- **Ending a session's process group leaves the commands it started running,** and looking under the session misses one whose own parent has ended already. A real session ran a script that started a server and then ended: the server was under nothing, in a group of its own, and still had the variable that the script gives to everything it starts. So that's how it's found.
- **Ctrl+C and going on work with a real session.** Stopped in milestone 2 with work that wasn't committed: after 0.4 seconds nothing was left running, the folder was clean and the work was on its side branch. The same command then built milestone 2 again and finished the spec, and the app did what the spec says. The fixes from milestone 4's review came after that. Since then the script has run with the fake agent, and with the real Claude Code against that server: a usage limit, a sign-in that isn't valid, and Ctrl+C.
- **A Ctrl+C can end a command before that has a process group of its own:** 63 of 8761 times on a Mac, with a signal every 2 milliseconds. So the script runs such a command again. Before that, pressing it over and over could keep the work from being put aside.
- **Claude Code refuses `npm run dev &` in a session where nobody can answer,** also when a line allows `npm run dev`: it says that it can't check what runs in the background. What an allowed script starts is another matter.
- **What a session writes at a usage limit, and when the sign-in isn't valid any more,** was seen with the real Claude Code and a small server of our own that answers as the API does, so without reaching a real limit. At a limit: a `rate_limit_event` with the status `rejected` and the reset in seconds, and a last event with `is_error` and status 429. Sessions that go well have such an event too, with the status `allowed`. Without a limit of the plan behind it, Claude Code tries a 429 again by itself for some minutes. When the reset has passed already there's no such event, so the script stops there. A sign-in that isn't valid any more: `authentication_failed`, after two tries of its own.
- **`claude auth status` says that you're signed in, and exits 0, when the sign-in has ended.** Only `loginExpiresAt` shows it. That's the last possible date: by its own words, the sign-in ends in the three days before it.
- **A session may set the spec to `done` itself** when it builds the last milestone. It's told not to, and the script puts it back when the milestone isn't done.
- **What `--disallowedTools` names is refused** even when `--allowedTools` names it too, for commands and for reading files.
- **A repair works as `/build <spec> milestone <n>` with the findings after it.** A real one fixed what the output of a check asked for, committed it, had everything since the start of the milestone reviewed, and reported `done`. A session may also read the full output, which is in the Git folder. This was seen before the fixes from milestone 2's review; the final code has run only with the fake agent, also on the commits those real sessions made, with the same result.
- **Text after `/build` isn't quite inert.** Claude Code didn't execute `` !`…` `` in it, but `@package.json` pulled in that file's contents. So output of a check that has an `@` and a path can add a file of the project to a repair's prompt.

- **A rule for `npm install zod` allows only that:** `npm install zod left-pad`, `npm install zod@latest` and `npm install zod --no-save` were refused. A rule for one command also allows it after `cd web &&`, with a variable in front, before a pipe, and with its output sent to a file.
- **The record says why something was refused.** For a command with several parts, it names the parts that need approval, and a line for each of those is enough. No line helps when a hook or an "ask" rule wants to ask: `git push` stayed refused with a rule for exactly that. The same goes for commands in brackets and for text after a heredoc, which Claude Code says it can't check. It said that of one with quotes too, and there the exact line did work, so the summary says that no line is sure to. What a hook forbids has no `permission_denied` event, only an error with the reason.
- **Decisions and packages work as meant.** One real session installed the only approved package, logged three small decisions, and the summary began with those. Another one needed a place for data that its spec forbids, and stopped with the question and a good suggestion.
- **The first package can make the Install line in AGENTS.md wrong.** In an app where that line said there was nothing to install, a session added an approved package, finished the work, and then stopped to ask about the line, because it may not change the Commands. That's by the rules, but the user could have been asked before the run. Since milestone 6, `/build-spec` asks (decision 75).
- **A `*` in a line can't be escaped.** `Bash(node a\*b)` didn't allow `node a*b`. So the line for a command with a `*` in it allows more than that command.

**Seen in Claude Code 2.1.358** (with Sonnet, 2026-12-25, one short session to read its record)

- **The last event says what the session used:** `duration_ms`, `total_cost_usd`, and `usage` with `input_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens` and `output_tokens`. Under `modelUsage` the cost has `costBasis: "list"`: it's what the use costs at the API's list prices, also when the sign-in is a subscription. The report says so.
- **`--json-schema` with a list of objects works:** the final review's form came back filled in, in `structured_output`.
- **The final review hasn't run with a real agent yet,** only with the fake one. The report was looked at in Chrome's headless shell in light, dark and 390 pixels wide. Chrome's own `--headless` keeps a wider window than you ask for, so a narrow page looks cut off there when it isn't.

**Seen with Claude Code 2.1.358 and Opus 5.6** (2026-12-26, the behaviour cases of milestone 6)

- **`/build-spec` works when it's typed in a headless session,** although it's a skill that only the user may start. Such a session has no AskUserQuestion, so it asked with a numbered list, and waited. The four cases of milestone 6 passed with Opus 5.6: a plain request got the command to type, a spec that wasn't approved was sent to `/interview`, the ratings spec got the question where ratings are kept and no command, and a spec with nothing open got the command at once. `spec-ready` passed only after the change below. On the final code, after the review, all four passed in one run, in 3 to 22 seconds and for $0.09 to $0.26 each.
- **A session that looks for gaps finds real ones.** In the search spec it asked what `read` prints without a title, which the spec doesn't say. So the case with nothing to ask has a spec of its own (decision 78). It also asked whether capitals matter in `read`, which the code settles, and read all of the script first. The skill now says that what the code does settles a question, and that the script checks the rest itself.

**Seen in Codex 0.180.0** (2026-12-26, with probes in the behaviour test app, and a server of our own as the API for the limit and the sign-in)

- **`codex exec` reads more of its prompt from stdin** until that's closed, so a session with an open stdin waits for ever. The script gives it none.
- **Trust is for the folder as Codex sees it.** On a Mac `/var` is `/private/var`, and with the other path Codex said that the project's settings were left out. The script passes the real path.
- **`--output-schema` needs every field in `required`,** or the turn fails with a 400. The answer is the last `agent_message`, as JSON text.
- **`--ephemeral` stops subagents:** the subagent finds no record of the thread that started it. Without it, each thread has its record in `~/.codex/sessions/<year>/<month>/<day>/rollout-<time>-<thread>.jsonl`. A subagent's begins with `agent_role`, then a copy of the history that started it, and has a `task_complete` when it's done.
- **`--ignore-user-config` still loads your own `~/.codex/rules`.** A rule there that forbade `git log` stopped it in a session. A rule without a decision allows. `codex execpolicy check` says what the rules decide about a command, and fails on a file it can't read. `network_rule(<host>, <protocol>, <decision>)` takes allow, deny, prompt or forbidden, and a file with one that has no decision can't be read.
- **The sandbox has no network** (`curl` exits 6, `npm` can't find the registry), **makes `.git` read-only, and nothing in it may listen on a port** (`EPERM` on 127.0.0.1). The temporary folder can be written. git-guard's rules allow `git add` and `git commit`, so those run outside it.
- **A rule lets a command out of the sandbox only when the whole line is allowed.** With a rule for `curl -sI <url>`, that ran outside, and so did two of them with `&&` or `;` when each had a rule. `curl … && echo`, `echo; curl …` and `curl … 2>&1` stayed in the sandbox. A rule for `npm install zod` also allows `npm install zod left-pad`, but not `npm install -D zod`.
- **A command that needed approval never ran:** its record has no exit code. One that the sandbox stopped has one (128). What a rule forbids isn't in the stream at all, only in the thread's own record, as `Rejected("\`<command>\` rejected: <reason>")`, quoted the way Rust prints a string.
- **What a hook refuses is only in that record too.** Codex runs every command through one `exec` tool, as JavaScript (`tools.exec_command({cmd: "cat .env"})`), and the stream has only that call. The record has the call and, with the same `call_id`, its output: "Command blocked by PreToolUse hook: <reason>".
- **At a usage limit:** one request, no tries again, a turn that fails with "You've hit your usage limit", and in the record `usage_limit_exceeded` with the window at 100 percent and when it resets. **A sign-in that isn't valid any more:** `unauthorized`. `codex login status` says you're signed in, and exits 0, also then, and says no date.
- **What a session used:** the turn's tokens in the stream, with what came from the cache. The time is in the record (`duration_ms`), the subagents' tokens in their own records, and no cost anywhere.
- **Codex gives each command variables of its own,** such as `CODEX_SANDBOX` and `CODEX_THREAD_ID`, so a run started from a Codex session would pass them on. The script leaves them out there.
- `-c developer_instructions=…` adds to the session's instructions, and `$build` in the prompt starts the skill.
- **The case `spec` passed with the real Codex** and its default model, on the code of milestone 7 before its review: both milestones test-first, a reviewer in each that its own record names, everything committed and nothing pushed, in 264 seconds and 1,308,525 tokens. Codex warned on stderr that it refuses every approval, as it should here. A session that ran `npm test && git add … && git commit …` got 128 from the sandbox, and then ran `git add` and `git commit` on their own, which git-guard's rules let out.

**Seen with the plugins** (Claude Code 2.1.358 with Opus 5.6, and Codex 0.180.0, 2026-12-26, milestone 8)

- **With `--setting-sources project`, a headless Claude Code session has none of your installed plugins.** `--plugin-dir <folder>` loads that one: its skills as `callista:<skill>`, its agent as `callista:reviewer`, and its hooks. In such a session, with Haiku, git-guard refused `git commit --no-verify`, and nothing was committed.
- **Claude Code writes out `${CLAUDE_SKILL_DIR}`.** Typed `/callista:build-spec`, a session gave the command with the plugin's own copy of the script, by its full path. Its reply said that no `--from` was needed, which the behaviour check first took for a `--from`. It reads the command itself now. After the review, `spec-ready` passed with each plugin: in Claude Code in 12 seconds and for $0.21, and in Codex in 20 seconds and 93,916 tokens, where the command named the plugin's script in Codex's folder, with `--agent codex`.
- **Codex has no `--plugin-dir`.** It loads a plugin from its own folder, `plugins/cache/<marketplace>/<plugin>/<version>` in `CODEX_HOME`, where `codex plugin add` copies the plugin's folder as it is. `-c 'plugins={"callista@callista"={enabled=true}}'` turns it on for one session, also without a `config.toml` and with `--ignore-user-config`. The dotted form, `-c 'plugins."callista@callista".enabled=true'`, doesn't. `codex debug prompt-input` shows which skills a session gets, without calling the API.
- **Codex gives a session the newest version of a plugin that it has.** With 4.0.9, 4.1.0 and 4.10.0 in its folder, and with 4.10.0, 4.9.0 and 4.2.0 made in that order, the skills were 4.10.0's: the highest by its numbers, not the last made nor the last as text. So a copy of the script that isn't the newest doesn't start (decision 101).
- **The case `spec` passed in an app that each plugin set up,** with the plugin's copy of the script: in Claude Code with Opus 5.6 in 225 seconds and for $2.19, and in Codex with its default model in 267 seconds and 1,366,217 tokens. Both milestones test-first, a reviewer in each, everything committed and nothing pushed. Codex's first session said that it used `callista:build`. Its sandbox refused a `git add`, so that try left work uncommitted, and the repair committed it.
- **A Codex session can write its call in single quotes:** `{cmd:'cat .env.git-guard-check'}`. That's the check the plugin's skills make first, which git-guard must refuse. The script read it as "a command", and listed it as refused. It reads both quotes now, and leaves that check out (decision 99). That fix, and the review's fixes to the script, have run with the fake agents only.

**Assumptions, unverified until a real run** (1 to 7 are verified, see above; 8 and 9 are settled)

1. A Claude Code session started with `--json-schema` and `--output-format stream-json` puts its structured answer in the last event. Breaks at: milestone 1.
2. With `--permission-prompts none`, a command that git-guard wants to ask about is refused and the session goes on. Breaks at: milestone 1.
3. The last event lists the commands that were refused. Breaks at: milestone 1, needed in 3.
4. `/build` started by name in a headless session follows all its steps, including the reviewer. The behaviour tests saw this for a plain request, not for a spec milestone. Breaks at: milestone 1.
5. An allow rule for `npm install zod` doesn't also allow `npm install zod other`. Breaks at: milestone 3. The `package.json` check covers it either way.
6. At a usage limit, the session's record says when it resets. Verified with a server of our own that sends the headers Claude Code looks for. The real API may send others. Then the script stops, and doesn't wait. Breaks at: the first real limit.
7. `claude auth status` gives the date the sign-in expires (seen in 2.1.354).
8. ~~Codex's record says that a subagent ran, but not which one (seen in 0.180.0), so there the reviewer check is weaker.~~ Settled in milestone 7: the subagent's own record says (decision 84).
9. ~~A session doesn't change what the check commands run.~~ Settled in milestone 2: it could, so the script now looks for it (decisions 36 and 37).
10. `claude auth status` exits 0 for every way of signing in, and a session can sign in without the user's own settings. Someone who signs in through those settings (`apiKeyHelper`, or variables under `env`) passes the start condition, and then the first session fails. Seen with one subscription only. Breaks at: the first user who signs in another way.
11. The installed Claude Code knows `--permission-prompts none`. An older one fails in the first session, when the branch is already there. Breaks at: the first user with an older version.
12. What a check runs is written in its command, in the `package.json` scripts it names, or in a file those name. The script doesn't look further: not at what such a file imports, nor at a command in `turbo.json`, a Makefile or Playwright's settings. A change to those settings files or to a test helper gives a warning, but a change to another imported file doesn't. Breaks at: the first session that makes a check pass that way.
13. Claude Code words its reasons for refusing something as it did in 2.1.354. With other words, the summary shows the reason, but no line that would allow the command. Breaks at: a newer Claude Code that changes them.
14. Packages come in through a `package.json` that Git sees. The script doesn't look in a catalog or `overrides` in `pnpm-workspace.yaml` (a change there gives a warning), in a repository inside the project, or in what `npx` runs when the project allows that. Breaks at: the first project with a pnpm catalog.
15. The exact install command works where the package is needed. pnpm and Yarn may refuse to add one in the root of a workspace without `-w` or `-W`; then it's listed as refused, or fails. Breaks at: the first workspace with one of those.
16. Nobody else changes files in the folder during a run. The script can't tell their work from the session's, so it would go to the side branch with the rest. Breaks at: the first user who works in the folder during a run.
17. What a session leaves running can be found. On a Mac, nobody can see the variables of a system program (`/bin/sleep`, `/usr/bin/python3`) or of one that renamed itself (`npm`). Those are found when another process in their group can be, or when the command that started them ran for a second or more. On Linux all of them can be, but this has only run on a Mac so far. Where there's no `ps`, or one that doesn't know the options it needs (BusyBox, as far as we know), only the session's own process group is ended. Breaks at: a system program that a very short command left behind, a small Linux image, and the first run of the tests on Linux.
18. A lock belongs to a run when the command of that process has `build-spec` in it. Breaks at: a copy of the script under another name.
19. Everyone who works in a folder sees the same processes. A run in a container and one outside it, in the same folder, don't see each other's. Breaks at: the first user with a dev container who starts one in each.
20. The session of the final review spawns the reviewer, and then says truly which findings it fixed. The script can only tell that the fixes pass the checks, and that a finding "fixed" without any change isn't. Breaks at: the first real final review.
21. Screenshots are in `test-results/screenshots/`, where `/build` and the reference `screens.mjs` put them, and a milestone that takes one again changes its time or size. Elsewhere, the report has none. The checks don't write there themselves: the reference Playwright configs use `test-results/pw-output/`. Breaks at: a project that saves them somewhere else, or an e2e suite that saves its screenshots there, which gives every milestone all of them.
22. The last event says what a session used, with the names seen in 2.1.358. Without `duration_ms`, `total_cost_usd` or `usage` the report says "not known", but a renamed field inside `usage` counts as 0. Breaks at: a Claude Code that changes them.
23. The report is opened where it was written. It shows the screenshots by their path from there, so moved, or served from a web server, it has none. Breaks at: someone who sends the report to a colleague.
24. `/build-spec` finds the gaps that matter, and doesn't ask about what's settled. The behaviour cases have one gap that would stop the run and one spec without any. A subtle gap may be missed, and then a session decides it, or stops. Breaks at: AC27, the first real spec.
25. `/build-spec` reads the allow list by eye. A rule in another form (`Bash(npm test *)`, or one that covers more) can be taken for missing, or a missing one for there. Then a command is refused in the run, and the report names the line, as before. Breaks at: an app with rules of its own.
26. `/build-spec` reads the script's files by name: in `state.json` `stopped`, `open`, `problems` and the statuses, the command to go on in `report.html`, and the files in `locks/`. No test ties the skill to the script. Breaks at: a rename in scripts/build-spec.mjs.
27. The behaviour cases of `/build-spec` look for the skill's own words, such as "plugged in" and "don't edit". Breaks at: a reworded step 5, or a model that says it in other words.
28. Codex keeps the record of each thread where 0.180.0 does, with the same names: the model in `turn_context`, the limits in `token_count`, how a turn ended in `task_complete`, and a subagent's `agent_role` in its first line. Without them, the report has no model or time, a usage limit stops the run instead of waiting, and no reviewer counts, so no milestone is done. Breaks at: a Codex that keeps them elsewhere, or in another shape.
29. A Codex command without an exit code was refused. Breaks at: a Codex that gives one to a refused command, or none to one that was stopped another way.
30. Codex writes what a rule forbids as it did in 0.180.0. With other words, that command isn't listed as refused. Breaks at: a Codex that changes them.
31. Codex holds a line of commands joined with `|` against its rules one by one, as it does with `&&` and `;`. A pipe wasn't tried. Breaks at: the first refused pipe that the suggested rules don't let out.
32. The installed Codex knows `--approvals-reviewer`, `--ignore-user-config`, `--dangerously-bypass-hook-trust` and `-c developer_instructions`. An older one fails in the first session, when the branch is already there. Breaks at: the first user with an older Codex.
33. At a real usage limit, Codex's record says when it resets, as it did with our own server. Otherwise the run stops, and doesn't wait. Breaks at: the first real limit with Codex.
34. A Codex session does its work in the sandbox, and gets out of it only through what a rule allows. That is more than the command: a `git commit` runs the pre-commit hooks outside it, and a rule for the browser tests runs the app and its tests outside it, so a session that changes those first can do there what the sandbox would stop. The script sees such a change only after the session (decisions 36 and 37). A check that needs the network or a port and has no rule can't be run by the session, only by the script. Breaks at: a project whose unit tests start a server, or a session that changes a hook or a test to get out.
35. A rule allows whatever follows its words: one for `npm install zod` also lets `npm install zod left-pad` out of the sandbox (seen in 0.180.0), and `npm install zod -g` too. The check of `package.json` after each milestone finds another package in the project, but not one installed for the whole machine. Breaks at: a session that installs that way.
36. The script reads a Codex reviewer, the model and the usage limit from the records in `CODEX_HOME`. A session can't write there in the sandbox, but a command outside it could, such as the hooks of a `git commit` (assumption 34), and leave a reviewer's record that no reviewer wrote. Breaks at: a session that does.
37. `--ignore-user-config` leaves out all of your `~/.codex/config.toml`, not only what it allows: also the provider (`model_provider`), the reasoning effort and where the sign-in is kept. The script passes on only the model. Someone who needs one of the others passes the start condition, and then the first session fails or works differently. Breaks at: the first such user.
38. Every `.rules` file in `.codex/rules/` counts as the project's, as it does for Codex, also one that git ignores and nobody committed. A rule kept out of git then allows its commands in this checkout only. Breaks at: the first project with such a file.
39. A Codex command is in the record as the `cmd` of a `tools.exec_command` call in the `exec` tool's JavaScript, in double or single quotes (seen in 0.180.0). With another shape, a command a hook refused is listed as "a command", with the hook's reason. Breaks at: a newer Codex that calls its tools another way.
40. Codex keeps a plugin it installed in `plugins/cache/<marketplace>/<plugin>/<version>` in `CODEX_HOME`, and names it `<plugin>@<marketplace>` (seen in 0.180.0). The plugin's copy of the script works its name out from where it is, and doesn't start elsewhere. Breaks at: a Codex that keeps its plugins another way.
41. The command that a run prints to go on names the copy of the script in the folder of that version of the plugin. An update can take that folder away, and then the command can't find the script. The plugins' pages say to ask `/build-spec` for the command again. Breaks at: the first update while a run is stopped.
42. Nothing changes the plugin's files during a run. An update does, and so would a session that writes there: then the run stops without a repair (decision 98). Claude Code may update a plugin by itself when a session starts. Breaks at: the first plugin that updates during a run.
43. A plugin's copy of the script runs only in an app that its plugin set up. Nothing checks that: in an app made from the template, the sessions would have the app's skills and the plugin's, and only the plugin's reviewer counts. Breaks at: someone who uses the plugin in an app made from the template, which the plugin's page says not to.
44. Codex names the folder of a version by its numbers, such as `4.1.0`. A version with another name, such as `4.2.0-beta`, isn't compared, so a copy of the script may run with a newer version's skills. Breaks at: a plugin version with a suffix.

## Decision log

<!-- prettier-ignore -->
| #   | Question | Decision | Decided by |
| --- | -------- | -------- | ---------- |
| 1 | What makes a run a success? | A trustworthy branch: every milestone marked done passed checks, browser tests and review. Stopping early is fine; claiming too much is not. | user |
| 2 | What drives the run? | A Node script that starts one new headless session per milestone, each running `/build`, and checks the results itself. | user |
| 3 | Parallel `‖` milestones? | Not in this version. One at a time; parallel can be a second spec. | user |
| 4 | Which agents? | Claude Code from milestone 1; a later milestone in this spec adds Codex. | user |
| 5 | Where does the work happen? | A new branch in the folder the user starts it in. No worktree of its own. Never pushes, never touches main. | user |
| 6 | When is a milestone done? | When the script has checked it: it reruns all checks and the browser tests, finds new commits and a clean tree, and the session's record shows a reviewer ran. One review of the whole branch at the end. | user |
| 7 | A milestone fails after its repairs? | Stop. The branch ends at the last good milestone, the failed work is kept separately, and the report says why. | user |
| 8 | Something the spec doesn't settle? | Small and easy to undo: pick the simplest, record it in the Decision log as the agent's, list it first in the report. Stop for data model, permissions, security, a new significant dependency, or anything that contradicts the spec. | user |
| 9 | How many repairs per milestone? | 2, each a new session that gets the failing output. A flag changes it. | user |
| 10 | The plan's usage limit is reached mid-run? | Wait for the reset if it falls within the run's total time, then go on with the same milestone. Otherwise stop, ready to continue. | user |
| 11 | What may sessions do without approval? | File edits and the commands on the project's allow list. Everything else is refused, and the report names what was refused. | user |
| 12 | Time limits? | 90 minutes per session, 8 hours per run. Flags change both. When time is up it stops cleanly and can be continued. | user |
| 13 | How does the user start it? | A skill only the user can start reads the whole spec, asks about every gap, checks the setup and prints one terminal command. The script runs in the user's own terminal, because a command inside a Claude Code session is stopped after 2 hours at most. | user |
| 14 | Name? | `/build-spec`, and `scripts/build-spec.mjs`. | user |
| 15 | New packages? | The spec lists them under "Approved packages". The script allows installing exactly those names. Any other package still stops the run. | user |
| 16 | What is left at the end? | One local HTML page, not committed: milestones, the agent's decisions, why it stopped, check results and screenshots. The terminal prints a short version. | user |
| 17 | Findings of the final review? | One session fixes blockers and should-fixes, the script reruns every check, and the rest goes in the report. If the fixes break a check, they're undone. | user |
| 18 | Plugins? | Yes, as the last milestone, for Claude Code and Codex. Until then the plugin build leaves the skill out. | user |
| 19 | What proof is needed? | A fake agent in CI for every rule, a small real run in the behaviour tests, and one real spec in the maintainer's own app before release. | user |
| 20 | Which model? | The user's own, with a flag. The report shows which one ran and what it used. | user |
| 21 | Where are the run's files kept? | In the project's git folder, so they can't be committed and no tool trips over them. | agent |
| 22 | How does the user continue a run? | With the same command. It starts at the first milestone that isn't done. | agent |
| 23 | May a session change permissions, hooks, skills or check commands? | No. The script stops the run. Otherwise a session could make its own checks pass. | agent |
| 24 | Tests that were removed or skipped? | A warning, not a stop, because removing a test is sometimes right. | agent |
| 25 | Must the checks pass before the run starts? | Yes. Otherwise nobody can tell what the run broke. | agent |
| 26 | Limit for one check? | 30 minutes. | agent |
| 27 | Where does this spec live? | Here, listed as template-only. Its criteria and next step aren't copied into the empty app forms. | agent |
| 28 | Which milestone gets the lock? | Milestone 1 refuses a second run and takes over from one that's gone, because AC2 covers every start condition. Milestone 4 keeps AC19, and changes how it's written down (52). | agent |
| 29 | Which of the user's own settings does a session get? | The model and what they deny. The rest isn't loaded, because it may allow more than the project does. That also leaves out their own hooks and "ask" rules. No MCP servers either. | agent |
| 30 | Does a parked open question stop the run? | Yes, like any other. Its default has to be in the Decision log first, or a session would have to guess that it counts. | agent |
| 31 | What if the checks change files themselves? | The run doesn't start: the script couldn't tell that from work a session left behind. | agent |
| 32 | What happens to a run that stopped, until milestone 4? | The same command refuses, says why the run stopped, and how to start over. Since milestone 4 it continues. | agent |
| 33 | May a session touch other branches? | No, the milestone fails. Decision 5 says never main, and a session could move it without leaving the run's branch. | agent |
| 34 | New files that Git ignores? | A warning, not a failure: most are caches, but one that the app needs is missing from a fresh clone. | agent |
| 35 | Who sets the spec's status? | Only the script. A session that says `done` too early would make the next start say that the spec is already built. | agent |
| 36 | May a session change what the check commands run? | No, that stops the run too: the `package.json` scripts a check reaches, with their `pre` and `post` scripts, and the files those execute, except tests. A file that a command only reads doesn't count. Otherwise a session could turn a check into one that always passes. A milestone that has to change one of them needs you. | agent |
| 37 | And the settings of the tools, such as `vitest.config.ts`, and test helpers? | A warning, like removed tests, because a milestone sometimes needs it. | agent |
| 38 | Which hooks are protected? | The agents' and Git's own, in `.githooks/` and `.husky/`. | agent |
| 39 | Does a repair need a reviewer? | Yes when it changed something, no when it didn't: then the last review still holds. Not when the session of that review was cut off (decision 58). | agent |
| 40 | What if failed work can't go in a branch? | It's moved to the run's folder. `git clean` would delete files that only the session's own `.gitignore` ignored, before anyone saw them. Files you had ignored before stay where they are and the script never adds them, because they may be secret. | agent |
| 41 | How are removed tests found? | By name, in JavaScript, Python and Go, so a renamed one is listed too. In other languages only files that are gone. | agent |
| 42 | How are approved packages written? | On one line, names only, with commas. A session gets a rule for each exact install command, for every package manager that has a lock file in the project. A `*` in a rule would allow more names behind it. | agent |
| 43 | May a session approve a package itself, by changing the spec? | No, that stops the run, like any change to its own permissions. | agent |
| 44 | What counts as a new package? | A name that no `package.json` in the project had when the milestone started. Another version is fine, and so are folders inside the project. A name that stands for something else (`npm:other`, or an address instead of a version) counts as that other thing, also under `overrides`, `resolutions` and pnpm's `overrides`. What comes from an address can't be approved by name, so the user adds it before the run. | agent |
| 45 | Which decisions does the summary list? | Every row that's new or changed in the Decision log since the milestone started, whoever it says decided it: nobody else was there. | agent |
| 46 | What if a session asks, but also did something it may not do? | The milestone has failed, and both are told. An answer alone wouldn't be enough. | agent |
| 47 | Which line would allow a refused command? | The exact one, for each part that was refused. A `*` that was in the command stays, and the summary says that it stands for anything. None for a whole script (a heredoc, or more than 200 letters), because it would never match again, and none for adding a package: that has to be approved in the spec. | agent |
| 48 | How does the script find what a session left running? | By a variable that everything it starts gets, then by what's under those, and by their process groups. It ends that after every session and every check, not only when it stops: a server that's still there could be what the browser tests look at. | agent |
| 49 | Is everything ended at once? | No. It's asked first, and gets 5 seconds. Otherwise Git could leave a lock file behind, and the work couldn't be saved. | agent |
| 50 | What does a continued run do with the work of a milestone that stopped? | Nothing: it starts that milestone again from the last good one. The work stays on its side branch. Only a wait for the usage limit goes on from the work that's there. | agent |
| 51 | Must the folder be on the run's branch to continue? | Yes. The script doesn't switch by itself, because the user may have put the answer in the spec on the branch they're on now, and it would be missed. | agent |
| 52 | One lock file, or one for each run? | One for each. With a single file, two runs that start together after a crash could both take it over. Now each writes its own before it looks for others, so both may refuse, but never both start. | agent |
| 53 | May the user change milestones that are done? | Not their titles, or their order. New work comes after them. What isn't built yet can change freely. | agent |
| 54 | What does `--from` say about the milestones before it? | That they weren't built or checked in this run. They're `skipped`, not `done`, because only the user says that they work. | agent |
| 55 | Does the usage limit use a try? | No repair, but it does count as a try, so each session keeps its own record. When it's reached during a repair, the next session still hears what had to be repaired. | agent |
| 56 | Does an API error that isn't the limit or the sign-in stop the run? | No, it counts as a failed try, as before. | agent |
| 57 | What if the work of the last session can't be put aside? | The run doesn't go on until that's solved. Otherwise work that nobody checked would become what the next session starts from. | agent |
| 58 | Does a review count when its session was cut off before it reported? | No. Only that session heard what the reviewer found, and a blocker would be gone without a word. The next session needs one of its own, also when it changes nothing. | agent |
| 59 | What if a run was cut off, and its session had changed the user's own settings? | The next start puts the work aside and stops there, once. A session may have taken out something that the user forbids, and nobody was told yet. | agent |
| 60 | What if the spec has another milestone in the place of one that was skipped? | The run asks for `--from` again. The user said that the old one works, not the new one. | agent |
| 61 | What if `ps` can't tell what's running? | Only the session's own process group is ended, and a lock counts for as long as its process is there. Refusing a start is better than two runs in one folder. | agent |
| 62 | How is the whole branch reviewed? | One session spawns the reviewer on everything since the run's first commit, fixes its blockers and should-fixes test-first, and leaves its nits. It's told what the script warned about and what each milestone left, cut to 40 items of 500 characters so that it fits on the command line. It reports every finding, with its severity and whether it's fixed. | agent |
| 63 | Do the checks run again when the final review changed nothing? | No: the checks after the last milestone stand. A finding it says it fixed then counts as left. | agent |
| 64 | What if the final fixes don't pass? | They go to `build-spec/<spec>-review-failed`, and the branch goes back to the last milestone. The spec is still built, with exit code 0, because every milestone passed. The report says that the fixes were undone, and every finding counts as left. The same goes for fixes that a milestone may not make either (protected files, packages, other branches, rewritten commits), also without a commit, and for fixes that aren't committed. Your own settings are the exception: Git doesn't keep them, so they can't be undone, and the run stops there. | agent |
| 65 | What if those fixes can't be put aside? | The run stops, and the next start puts them aside first and reviews again. Otherwise fixes that failed would stay on a branch that's called built. | agent |
| 66 | What if the final review doesn't finish? | The run stops, as in a milestone: the time limit, the usage limit, the sign-in, Ctrl+C and a crash work the same. No reviewer or no report doesn't finish it either. There's no repair, since there's only one round. The same command reviews again. | agent |
| 67 | What if a milestone is built after the final review? | All of the branch is reviewed again. That happens when the spec got another milestone while the run was stopped. | agent |
| 68 | Which screenshots belong to a milestone? | The images in `test-results/screenshots/` that it wrote or changed, by time and size. They're copied when it ends, also when it isn't done. Links aren't followed, to a file or a folder, and a folder that can't be read has none. A copy that fails is a warning, and doesn't stop the run. | agent |
| 69 | Are the screenshots inside the report? | No, it links the copies by their path, so the page stays small. "One file" means that its styles are inside it and it loads nothing from elsewhere. A Content-Security-Policy keeps scripts out, should the escaping ever miss something. | agent |
| 70 | Where does what each session used come from? | Its own record, when the report is written: time, tokens in (with the cache), tokens out and cost, as Claude Code says it. That cost is at list prices, also on a subscription. A session whose record doesn't say is "not known". | agent |
| 71 | How does a milestone tell what its review left? | An optional list in its report, one finding each, with its severity and why. Only the last session that had a reviewer counts. It goes to the final reviewer and in the report. | agent |
| 72 | Does a report that can't be written stop the run? | No. The terminal says why, and the run ends as it would have. | agent |
| 73 | Is a decision of work that was put aside in the Decision log? | Only on its side branch, so the summary and the report say which branch that is. | agent |
| 74 | When is a spec still built? | For as long as its branch has the commits of every milestone and of the final review's fixes, unless those were undone. A run that's done checks that before it says so, and so does one that goes on. | agent |
| 75 | What else does `/build-spec` check before the run? | What a session may not change and would stop on: an Install line that an approved package makes wrong, and the commands under Commands that a session runs (all checks, tests, e2e, lint, typecheck, build, screenshots, seed) without a line in the allow list. It asks before it changes either, since one is a permission. A check command it leaves alone, because the run checks that those pass before it starts. When one only works after a milestone, it says that the run will stop there. The rest of the start conditions are the script's. | agent |
| 76 | What does `/build-spec` do with a run that has started before? | It takes the command to go on from the report, so the flags stay, and adds `--from` only for a milestone that you built by hand since. A milestone that stopped with a question gets it asked, and the answer goes in the spec on the run's branch. It changes nothing when a run is going, or was cut off with its work still `open` on the branch, because the next start puts that work aside, with whatever was committed on top. A run that finished, or whose branch is gone, it only names. On another branch it gives the `git switch` and stops, as the script would. | agent |
| 77 | Where is `/build-spec` before milestones 7 and 8? | In the template for every agent, since AGENTS.md is the same for all of them, and it says that the sessions are Claude Code's. The plugins leave it out and never mention it until milestone 8. The start pages for Codex and Antigravity name it from milestone 7. | agent |
| 78 | How are AC23 and AC24 tested? | Four behaviour cases. `whole-spec` asks in plain words. `spec-gap` has the ratings spec, whose gap stops `spec-blocked`. `spec-draft` isn't approved. `spec-ready` has nothing to ask and must get the command, so a skill that asks about everything doesn't pass. It has a spec of its own, `01-count.md`, because a real session found a gap in the search spec. | agent |
| 79 | How does a run choose its agent? | `--agent claude` or `codex`, Claude Code when it isn't given. A run that has started before goes on with the agent it had, unless `--agent` says otherwise. Then the next sessions are the other one's, and the report has both. | agent |
| 80 | How may a Codex session act when nobody can approve anything? | In Codex's `workspace-write` sandbox, with approvals going to the user, who isn't there, so each one is refused. What a rule in `.codex/rules/` allows runs outside the sandbox. The folder and its hooks are trusted for the session only, and your own `config.toml` isn't loaded. | agent |
| 81 | How does a Codex session install an approved package? | With a rule in `.codex/rules/project.rules` for each command that installs one, which `/build-spec` adds and commits when you say yes. The script doesn't start while one is missing, and prints them. | user |
| 82 | What if your own Codex rules allow something? | The run doesn't start, and names those rules: every session would get them, and Codex can't leave them out. Rules that only ask or forbid are fine. | user |
| 83 | `--ephemeral`? | No: with it, a subagent can't start (seen in 0.180.0). So the sessions are in Codex's history, and their records are where the script reads the reviewer, the model, the usage limit and how a session ended. | agent |
| 84 | When did a Codex reviewer run? | When a subagent's own record says `agent_role: "reviewer"` and has a `task_complete` without an error. | agent |
| 85 | What does a Codex session cost? | Not known: Codex says tokens only. The report says so, and adds the tokens of its subagents. Its total is "All of it" when every session said its time, and either every one or none said a cost. | agent |
| 86 | A Codex sign-in that ends during the run? | No warning before the run: `codex login status` says no date, and exits 0 also when the sign-in doesn't work any more. A session that ends with `unauthorized` stops the run with `codex login`. | agent |
| 87 | The shape of a Codex report? | The same as Claude Code's, with every field required, as Codex needs. A field that doesn't apply comes back empty and is left out, but only one that Claude Code's shape doesn't require: a milestone with an empty summary isn't done. The shapes are files in the run's folder, `schemas/`. | agent |
| 88 | The line that would allow a refused Codex command? | A `prefix_rule` for `.codex/rules/project.rules`, one for each part that no rule allows yet, as `codex execpolicy check` decides with the project's rules and yours. None for a script, a package, a rule that asks or forbids, or a command with a redirect, a variable, brackets, an assignment such as `CI=1` or a comment, which Codex lets out of its sandbox only without them. None either for an install that names no approved package, such as `npm install` or `npm i -D`: a rule allows whatever follows its words, so one for it would let any package in. | agent |
| 89 | Codex's own variables? | In a run started from a Codex session (`CODEX_THREAD_ID` is there), every `CODEX_` variable but `CODEX_HOME` and `CODEX_API_KEY` is left out. | agent |
| 90 | Codex rules it can't read? | The run doesn't start, and names the file with what Codex says about it. | agent |
| 91 | Commands that need a port or the network, with Codex? | A rule each, which `/build-spec` asks you about. In the sandbox nothing may listen on a port (seen in 0.180.0), so a session couldn't run the browser tests otherwise. | agent |
| 92 | A command a hook refused, with Codex? | It's listed with the hook's reason, read from the thread's own record, and gets no line: a rule can't allow what a hook forbids. | agent |
| 93 | Which of your own Codex rules allow something? | Every `prefix_rule` and `network_rule` whose decision isn't `prompt`, `forbidden` or `deny`, wherever it is in the file, also inside a list or another call. | agent |
| 94 | Which script does a plugin's `/build-spec` give you? | The copy in its own skill folder: an app that a plugin set up has no `scripts/build-spec.mjs`. Claude Code writes out `${CLAUDE_SKILL_DIR}` in the command, and Codex is told to write out `<skill>`. For a run that has started before, the flags come from its report, and the script stays this one. | agent |
| 95 | Which skills do the sessions of a plugin's copy get? | Its plugin's: Claude Code's get `--plugin-dir` with the plugin's folder and start `/callista:build`, and Codex's get `-c plugins={…}` with the plugin's name and start `$callista:build`. With `--setting-sources project`, a session has none of your installed plugins (seen in 2.1.358). A reviewer counts when it's the plugin's own: `callista:reviewer` in Claude Code, and in Codex the app's `reviewer`, which the plugin's setup adds. | agent |
| 96 | A plugin's copy with the other agent? | A copy is for its own plugin's agent, which is also what it runs without `--agent`. With the other one, or for a run that had it, it doesn't start, and says to use the command that the other plugin gives. | agent |
| 97 | A Codex copy outside Codex's folder of plugins? | It doesn't start: Codex loads a plugin only from there, and the name that turns it on comes from the path. | agent |
| 98 | What if the plugin's files change during a run? | The run stops without a repair, as when a session changes the agents' files: they are the skills and the hook that every session gets. The script compares every file of the plugin, links too, but not `.DS_Store`. A plugin that's gone, or can't be read, has changed. | agent |
| 99 | The check that git-guard is on, in a run with Codex's plugin? | It isn't listed as refused: the plugin's skills run `cat .env.git-guard-check` first, and git-guard must refuse it. Only that command, with git-guard's reason for it alone: a line that does more, or another reason, is listed. | agent |
| 100 | Antigravity's plugin? | No `/build-spec`: the script runs only Claude Code and Codex sessions, and those can't load Antigravity's plugin. Its AGENTS.md and `/interview` don't mention it. | agent |
| 101 | A Codex copy when Codex has a newer version of the plugin? | It doesn't start, and says to use the command that `$callista:build-spec` gives: Codex gives the sessions the newest version's skills (seen in 0.180.0), and the script should be the same version's. Older ones don't matter. | agent |
| 102 | A run that was cut off after a session changed the plugin? | The next start puts the work aside and stops there, once, as with your own settings (decision 59): the plugin as it was is kept with the milestone. An update since then is another folder, and the run goes on from how that one is. Every stop for a changed plugin says that it's still changed, since Git can't undo that. | agent |

## Open questions

None.

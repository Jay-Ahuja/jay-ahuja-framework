---
name: build-spec
description: Build every milestone of an approved spec while you're away. Asks about what the spec leaves open, checks its packages and permissions, then prints the one command that runs scripts/build-spec.mjs in your own terminal. Not for writing a spec, which is /interview.
---

<!-- Generated from .claude/skills/build-spec/SKILL.md by scripts/agent-files.mjs. Edit that file, not this one. -->

**Only the user starts this skill.** If they didn't type its name, stop here and reply with the command to type.

Get this spec ready to build unattended: (the text typed after this skill's name, or the request you started it for)

This skill writes no code and doesn't start the run. Nobody can answer a question during the run, so it settles them now, then gives the user one command for their own terminal: a run can take 8 hours, longer than an agent's session keeps a command going.

## 1. Pick the spec

- The one named in the arguments. Otherwise the only spec in `docs/specs/` whose Status is `approved` or `building`; when there are more, ask which.
- **Status isn't `approved` or `building`,** or something is still under Open questions: say so, point to `/interview <spec path>`, and stop.
- **Status `done`:** say it's built, and stop.
- **A command in AGENTS.md still says `TODO`:** point to `/bootstrap-project`, and stop.
- **`git status` isn't clean:** list what's changed. The run won't start until that's committed or removed, and it's never committed along with your changes.
- **A run of this spec has started before** (there's a `build-spec/<spec name>/state.json` in the folder `git rev-parse --git-dir` names): the same command goes on with it, at the first milestone that isn't done. Say why it stopped (`stopped`). A milestone that `needs you` has its question in `problems`: ask it in step 2. The answer goes in the spec on the run's branch, `build-spec/<spec name>`. When the folder is on another branch, give the user `git switch build-spec/<spec name>`, and stop.

## 2. Ask about the gaps

Read the spec as the builder of each milestone will, with docs/architecture.md (Gotchas, Assumptions) and the code each milestone touches. For each milestone that isn't built, list what its builder would have to guess: what its code or tests need that the spec, the code and the docs don't settle. Look facts up yourself. What the code already does one way, such as how it looks a name up, settles that for the new code too: a gap is a decision only the user can make.

During the run, a session stops at a gap about the data model, permissions, security, a package, or anything that goes against the spec or the code. A smaller one it decides itself, and logs as `agent (unattended)`. Asking now saves both.

- Ask in rounds of up to 4, with your question tool if you have one (AskUserQuestion in Claude Code), otherwise as a numbered list, and wait. Each question names its milestone and offers 2–4 options, your recommendation first. "You decide" is an answer: make the call, and it's `agent`'s.
- Write each answer where it belongs in the spec (a flow, a rule, the data), and as a new row of the Decision log, decided by `user` or `agent`. Never change the Status line, or the titles and order of milestones that are built.
- An answer that adds a flow or a milestone makes a new plan: point to `/interview <spec path>`, and stop.
- No gaps: say so in one line.

## 3. Packages and permissions

A session may not change these, so each one that's missing stops the run.

- **Packages:** every npm package a milestone needs that no `package.json` has yet must be under "Approved packages" in the spec: one line, names only, with commas between them, or `none`. Ask about each one that isn't, and add the ones the user approves. Outside a `package.json` project, ask the user to install them before the run.
- **The Commands in AGENTS.md:** when an approved package makes one wrong, such as an Install that says there's nothing to install, ask the user, and fix it now.
- **Allowed commands:** a session runs only what `.claude/settings.json` allows. Each command under Commands that a session runs (tests, e2e, lint, typecheck, build, screenshots, seed) needs a line under `permissions.allow`, such as `"Bash(npm run e2e:*)"`. Ask before you add the missing ones: that changes permissions.

The script checks the other start conditions itself when it starts, so there's no need to read it.

Commit what steps 2 and 3 changed, if anything: `docs(spec): settle <spec name> before an unattended build`.

## 4. Where it starts

- A run that has started before goes on by itself: no `--from`.
- Otherwise, at the first milestone that docs/progress.md and the ticked acceptance criteria don't show as built. When that isn't milestone 1, add `--from <n>`, and say that the run doesn't check the milestones before it. When the two disagree, ask.

## 5. The command

Print the command, to paste in a terminal in this folder:

```
node scripts/build-spec.mjs <spec path> [--from <n>]
```

Then say, in a few short lines:

- Until the run ends, the folder is its own: don't edit, commit or switch branches here.
- Leave the computer on and plugged in, and a laptop open. It keeps a Mac awake, but a closed lid still puts it to sleep.
- Its sessions are Claude Code's, whichever agent you're in now, on the account `claude` is signed in to, with your usual model (`--model` changes it). It takes up to 8 hours (`--hours`).
- Ctrl+C stops it safely, and the same command goes on from there.
- At the end it prints a summary and a link to its report. The work is on the branch `build-spec/<spec name>`, for you to look at and merge. It never pushes.

Don't run the command, and don't start `/build`.

Report: the gaps and how they were settled, what was committed, and the command.

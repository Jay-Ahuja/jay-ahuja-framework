---
name: build-spec
description: Build every milestone of an approved spec while you're away. Asks about what the spec leaves open, checks its packages and permissions, then prints the one command that runs its script in your own terminal. Not for writing a spec, which is $callista:interview.
---

**Only the user starts this skill.** If they didn't type its name, stop here and reply with the command to type.

Below, `<skill>` is the folder this SKILL.md is in. Write out its full path in commands.

**If AGENTS.md has no `Template:` line, this project isn't set up for Callista, so don't follow this skill.** If the user typed its name, tell them to type `$callista:bootstrap-project <idea>` first. Otherwise carry on with their request the way you would without it.

**Check that git-guard is on: run `cat .env.git-guard-check`** (there's no such file). git-guard must refuse it. If it doesn't, nothing protects this project in Codex, so stop here. Run `node "<skill>/../bootstrap-project/scripts/setup.mjs" --app .`, and fold in what's missing from any `.codex/` file under "kept yours". Then ask the user to start Codex again in this folder, trust it, approve git-guard with `/hooks`, and repeat their request.

Get this spec ready to build unattended: (the text typed after this skill's name, or the request you started it for)

This skill writes no code and doesn't start the run. Nobody can answer a question during the run, so it settles them now, then gives the user one command for their own terminal: a run can take 8 hours, longer than an agent's session keeps a command going. The run's sessions are Codex's (`--agent codex`), with the skills of this plugin, and need `codex` installed and signed in.

Below, `<spec name>` is the spec's file name without `.md`, and the run's folder is `build-spec/<spec name>/` in the folder that `git rev-parse --git-dir` names.

## 1. Pick the spec

- **A run is going in this folder now:** a file in `build-spec/locks/`, in the Git folder, is named after a process that `ps -o command= -p <number>` shows with `build-spec` in it. Say so, change nothing, and stop.
- The spec named in the arguments. Otherwise the only spec in `docs/specs/` whose Status is `approved` or `building`; when there are more, ask which. When there's none, point to `$callista:interview`, and stop.
- **Status `done`:** say it's built, and stop.
- **Status isn't `approved`, `building` or `done`,** or something is still under Open questions: say so, point to `$callista:interview <spec path>`, and stop.
- **A command in AGENTS.md still says `TODO`:** point to `$callista:bootstrap-project`, and stop.
- **A run of this spec has started before** (its folder has a `state.json`):
  - `stopped` is empty: the run finished. Say so, with its branch `build-spec/<spec name>`, and stop.
  - Its branch `build-spec/<spec name>` is gone: the run can't go on. Say so, and stop.
  - The folder is on another branch: the answers have to go in the spec on the run's branch. Give the user `git switch build-spec/<spec name>`, and stop.
  - A milestone or the final review is still `open`: the run was cut off, and its work, which nobody has checked, is still on the branch, committed or not. Change nothing, and don't take that work for the user's: the next start puts it aside itself. Give the command (step 5), and stop.
  - Otherwise, say why it stopped (`stopped`). A milestone that `needs you` has its question in `problems`: ask it in step 2.
- **`git status` isn't clean:** list what's changed. The run won't start until that's committed or removed, and it's never committed along with your changes.

## 2. Ask about the gaps

Read the spec as the builder of each milestone will, with docs/architecture.md (Gotchas, Assumptions) and the code each milestone touches. For each milestone that isn't built, list what its builder would have to guess: what its code or tests need that the spec, the code and the docs don't settle. Look facts up yourself. What the code already does one way, such as how it looks a name up, settles that for the new code too: a gap is a decision only the user can make.

During the run, a session stops at a gap about the data model, permissions, security, a package, or anything that contradicts the spec. A smaller one it decides itself, and logs as `agent (unattended)`. Asking now saves both.

- Ask in rounds of up to 4, with your question tool if you have one (AskUserQuestion in Claude Code), otherwise as a numbered list, and wait. Each question names its milestone and offers 2–4 options, your recommendation first. "You decide" is an answer: make the call, and it's `agent`'s.
- Write each answer where it belongs in the spec (a flow, a rule, the data), and as a new row of the Decision log, decided by `user` or `agent`. Never change the Status line, or the titles and order of milestones that are built.
- An answer that adds a flow or a milestone makes a new plan: point to `$callista:interview <spec path>`, and stop.
- No gaps: say so in one line.

## 3. Packages and permissions

A session may not change these, so each one that's missing stops the run.

- **Packages:** every npm package a milestone needs that no `package.json` has yet must be under "Approved packages" in the spec: one line, names only, with commas between them, or `none`. Ask about each one that isn't, and add the ones the user approves. Outside a `package.json` project, ask the user to install them before the run.
- **The Install line in AGENTS.md:** when an approved package makes it wrong, such as one that says there's nothing to install, ask the user, and fix it now. A check (All checks, Build, the browser tests) can't change now: the run checks that they pass before it starts. When one only works after a milestone, say the run will stop there, and suggest building that milestone by hand first.
- **Allowed commands:** a session runs commands in Codex's sandbox, which has no network, and where nothing may listen on a port. Only a rule in `.codex/rules/project.rules` lets a command out, and nobody is there to approve one:
  - Each approved package needs a rule for each command that installs it. The script refuses to start without them, and prints them: `prefix_rule(pattern = ["npm", "install", "zod"], decision = "allow")`, and the same with `"-D"`.
  - Each command under Commands that starts a server or uses the network (e2e, screenshots, the dev server, a seed that downloads) needs one too, such as `prefix_rule(pattern = ["npm", "run", "e2e"], decision = "allow")`. A rule allows every command that starts with its words, and it applies only when the whole command is allowed: `npm run e2e 2>&1` stays in the sandbox.
  - Ask before you add any: that changes permissions, and what such a command starts, such as the app and its tests, runs outside the sandbox too. Your own rules in `~/.codex/rules` may only ask or forbid. The script won't start while one allows something, since every session would get it.

The script checks the other start conditions itself when it starts, so there's no need to read it.

Commit what steps 2 and 3 changed, if anything: `docs(spec): settle <spec name> before an unattended build`.

## 4. Where it starts

- **Where the run would go on by itself:** a new run starts at milestone 1, and one that has started before at its first milestone that isn't `done` or `skipped` in `state.json`.
- **Where it should start:** the first milestone that docs/progress.md and the ticked acceptance criteria don't show as built, and that a run hasn't done. When the two disagree, ask.
- When those are different milestones, add `--from <n>`, and say that the run won't build or check the ones before it. It never builds a `done` milestone again.

## 5. The command

Print the command, to paste in a terminal in this folder:

```
node "<skill>/scripts/build-spec.mjs" <spec path> --agent codex [--from <n>]
```

For a run that has started before, keep the flags of the command to go on in its `report.html`, if there is one, such as `--model`: they're the ones the run was started with. Its script stays the one above. Set `--from` as step 4 says.

Then say, in a few short lines:

- Until the run ends, the folder is its own: don't edit, commit or switch branches here.
- Leave the computer on and plugged in, and a laptop open. It keeps a Mac awake, but a closed lid still puts it to sleep.
- It runs on the account `claude` (or `codex`) is signed in to, with your usual model (`--model` changes it), for up to 8 hours (`--hours`).
- Ctrl+C stops it safely, and the same command goes on from there.
- At the end it prints a summary and a link to its report. The work is on the branch `build-spec/<spec name>`, for you to look at and merge. It never pushes.

Don't run the command, and don't start `$callista:build`.

Report: the gaps and how they were settled, what was committed, and the command.

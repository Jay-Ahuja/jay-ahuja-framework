---
name: interview
description: Plan before building — grill the user about an app, feature or change until every decision is made, then write a detailed spec with tracer-bullet milestones. Writes no code. Use when a request is large or vague, such as a new flow, a data model change, several features at once, or decisions only the user can make.
---

Below, `<skill>` is the folder this SKILL.md is in. Write out its full path in commands.

**If AGENTS.md has no `Template:` line, this project isn't set up for Callista.** If the user didn't type this skill's name, don't follow it: carry on with their request the way you would without it. If they did, set the project up first. Run `git init` if this folder isn't a repository yet, then `node "<skill>/../bootstrap-project/scripts/setup.mjs" --app .`. It adds the files Callista needs and never changes one that's there. For each file under "kept yours" that isn't one of the project's own docs, compare the two and fold in what's missing, including the `Template:` line in AGENTS.md. Ask when they contradict each other.

**Check that git-guard is on: run `cat .env.git-guard-check`** (there's no such file). git-guard must refuse it. If it doesn't, nothing protects this project in Codex, so stop here. Run `node "<skill>/../bootstrap-project/scripts/setup.mjs" --app .`, and fold in what's missing from any `.codex/` file under "kept yours". Then ask the user to start Codex again in this folder, trust it, approve git-guard with `/hooks`, and repeat their request.

Interview about: (the text typed after this skill's name, or the request you started it for)

1. Pick the spec file:
   - for a new idea, `docs/specs/<NN>-<slug>.md`, where NN is the next number
   - if a spec path was given, that file (you're revising it)
2. Use the **`callista:grilling`** skill in **`full`** mode (or `quick` if the arguments say so) to interview the user and write that spec, through to approval.
3. **Hand off.** Recommend a fresh session (`/clear` in Claude Code), since a clean context builds better than the long interview context, then "continue" or the next command:
   - **App not set up yet** (AGENTS.md's Commands section is still a TODO): `$callista:bootstrap-project`, which only the user can start. It finds the approved spec, skips its own quick interview, and plans its first milestone from the spec.
   - **Otherwise:** `$callista:build <spec path> milestone 1`. To build all of its milestones while they're away, `$callista:build-spec <spec path>`, which only the user can start.
   - If the milestones split into independent parts (`‖`), mention that `$callista:parallel-plan <spec path>` fits.

**Never start implementing in this skill,** even if the user asks mid-interview. Finish or park the open questions first, then hand off.

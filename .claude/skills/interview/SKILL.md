---
name: interview
description: Plan before building — grill the user about an app, feature or change until every decision is made, then write a detailed spec with tracer-bullet milestones. Writes no code.
argument-hint: <idea or feature> | <docs/specs/file.md to revise> [quick]
disable-model-invocation: true
---

Interview about: $ARGUMENTS

1. Pick the spec file:
   - for a new idea, `docs/specs/<NN>-<slug>.md`, where NN is the next number
   - if a spec path was given, that file (you're revising it)
2. Use the **`grilling`** skill in **`full`** mode (or `quick` if the arguments say so) to interview the user and write that spec, through to approval.
3. **Hand off.** Recommend `/clear` and a fresh session (a clean context builds better than the long interview context), then the next command:
   - **App not set up yet** (CLAUDE.md's Commands section is still a TODO): `/bootstrap-project`. It finds the approved spec, skips its own quick interview, and plans its first milestone from the spec.
   - **Otherwise:** `/build <spec path> milestone 1`.
   - If the milestones split into independent parts (`‖`), mention that `/parallel-plan <spec path>` fits.

**Never start implementing in this skill,** even if the user asks mid-interview. Finish or park the open questions first, then hand off.

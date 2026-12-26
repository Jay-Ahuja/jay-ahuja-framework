---
name: interview
description: Plan before building — grill the user about an app, feature or change until every decision is made, then write a detailed spec with tracer-bullet milestones. Writes no code. Use when a request is large or vague, such as a new flow, a data model change, several features at once, or decisions only the user can make.
---

<!-- Generated from .claude/skills/interview/SKILL.md by scripts/agent-files.mjs. Edit that file, not this one. -->

Interview about: (the text typed after this skill's name, or the request you started it for)

1. Pick the spec file:
   - for a new idea, `docs/specs/<NN>-<slug>.md`, where NN is the next number
   - if a spec path was given, that file (you're revising it)
2. Use the **`grilling`** skill in **`full`** mode (or `quick` if the arguments say so) to interview the user and write that spec, through to approval.
3. **Hand off.** Recommend a fresh session (`/clear` in Claude Code), since a clean context builds better than the long interview context, then "continue" or the next command:
   - **App not set up yet** (AGENTS.md's Commands section is still a TODO): `/bootstrap-project`, which only the user can start. It finds the approved spec, skips its own quick interview, and plans its first milestone from the spec.
   - **Otherwise:** `/build <spec path> milestone 1`.
   - To build all of its milestones while they're away: `/build-spec <spec path>`, which only the user can start.
   - If the milestones split into independent parts (`‖`), mention that `/parallel-plan <spec path>` fits.

**Never start implementing in this skill,** even if the user asks mid-interview. Finish or park the open questions first, then hand off.

---
name: parallel-plan
description: Parallel mode, step 1 — split a feature into independent tasks with owned files and separate test environments so 2–3 agents can build them in worktrees without colliding.
argument-hint: <feature>
disable-model-invocation: true
---

Feature: $ARGUMENTS

1. Read docs/progress.md, docs/architecture.md, the feature's spec in `docs/specs/` and the relevant code.
   - Steps marked `‖` in the spec's milestones are candidates for parallel tasks.
   - Each task's acceptance criteria come from the spec.
   - With no approved spec for a feature this big, recommend `/interview` first.
2. **Check that it really splits.** Look for shared hotspots: schema/migrations, shared types, routing/nav, the root route, root layout, package manifests and config. If the parts can't avoid editing the same files, say so and recommend `/build` instead. That's a fine outcome.
3. **Do the shared work first** (task 0) and commit it on main before splitting. That covers schema migrations, shared types, interfaces between parts, and route moves. **If it changes the data model, verify that an existing database with real data upgrades cleanly**, using a copy seeded with the previous version.
4. **Split into 2–3 tasks.** Each one finishes in one session, owns a disjoint set of paths and has its own acceptance criteria.
   - Owning `x.ts` also owns its tests (`x.test.ts`, `x.spec.ts`).
   - No task owns shared docs (progress.md, architecture.md, requirements.md). Tasks put their notes in their Handoff section, and `/review-integrate` moves them into the shared docs.
5. Write the plan in chat: tasks, owned paths, dependencies, the interfaces between them, and each task's environment. **Wait for approval.**
6. After approval, write `docs/tasks/<NN>-<slug>.md` for each task from docs/tasks/TEMPLATE.md. Fill in the **Environment** section with a unique port, a separate database path and the e2e command. Commit the task files, plus task 0, to main.

Finish with the exact commands to launch each task in its own terminal:

```sh
claude --worktree <slug>
# then inside that session:
/implement-task docs/tasks/<NN>-<slug>.md
```

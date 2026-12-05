---
name: parallel-plan
description: Parallel mode, step 1 — split a feature into independent tasks with owned files so 2–3 agents can build them in separate worktrees without colliding.
argument-hint: <feature>
disable-model-invocation: true
---
Feature: $ARGUMENTS

1. Read docs/progress.md, docs/architecture.md and the relevant code.
2. **Check that it really splits.** Look for shared hotspots: schema/migrations, shared types, routing/nav, root layout, package manifests, config. If the parts can't avoid editing the same files, say so and recommend `/build` instead. That's a fine outcome.
3. **Do the shared work first.** Anything all tasks depend on (schema changes, shared types, interfaces between parts) is task 0. Implement and commit it on main before splitting, or make it its own first task.
4. **Split into 2–3 tasks.** Each one finishes in one session, owns a disjoint set of paths, and has its own acceptance criteria and checks.
5. Write the plan in chat: tasks, owned paths, dependencies, and the interfaces between them. **Wait for approval.**
6. After approval, write `docs/tasks/<NN>-<slug>.md` for each task using docs/tasks/TEMPLATE.md, and commit the task files (plus task 0) to main.

Finish with the exact commands to launch each task in its own terminal:
```sh
claude --worktree <slug>
# then inside that session:
/implement-task docs/tasks/<NN>-<slug>.md
```
Remind the user to use separate dev-server ports and test databases per worktree.

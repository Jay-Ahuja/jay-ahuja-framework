---
name: implement-task
description: Parallel mode, step 2 — implement one task file inside its own worktree, staying within its owned paths.
argument-hint: <docs/tasks/NN-slug.md>
disable-model-invocation: true
---
Task file: $ARGUMENTS

1. Read the task file in full, then CLAUDE.md commands and the read-only context it lists. Confirm you're in a worktree on a task branch (`git branch --show-current`), not main.
2. **Edit only the owned paths.** If you need to change a file outside them, or an agreed interface, stop and report it. Don't work around it.
3. Implement in small steps with local commits, and add tests for the acceptance criteria.
4. Run the checks, plus the task's own verification commands. Use this worktree's own port and test database.
5. Run the `reviewer` subagent on `git diff main...HEAD` against the task file. Fix blockers.
6. Fill in the task file's Handoff section: commits, check results, deviations, open issues. Commit it.

Don't merge, rebase onto main or push. Report: branch name, commits, check results, anything blocked or out of scope.

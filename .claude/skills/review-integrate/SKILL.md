---
name: review-integrate
description: Parallel mode, step 3 — review finished task branches and merge them into main one at a time, with full checks after each.
argument-hint: [task files or branch names — defaults to all tasks with a filled Handoff]
disable-model-invocation: true
---
Integrate: $ARGUMENTS

1. List the task branches (`git worktree list`, `git branch`) and match them to docs/tasks/ files. Skip any whose Handoff isn't filled in, and say so.
2. For each branch, run the `reviewer` subagent on `git diff main...<branch>` against its task file. Check that it stayed within its owned paths (`git diff --stat main...<branch>`).
3. Summarize each branch: verdict, findings, out-of-scope edits. Fix small issues here; send bigger ones back to that task's session. **Ask before merging.**
4. Merge one branch at a time, in dependency order. After each merge, run the full checks from CLAUDE.md. If something breaks, stop and report instead of piling on more merges.
5. When everything is merged and green, update docs/progress.md, mark the task files done, and tell the user which worktrees and branches can be removed.

Report: what was merged, the check results after each merge, unresolved findings, and the cleanup commands.

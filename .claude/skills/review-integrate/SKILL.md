---
name: review-integrate
description: Parallel mode, step 3 — independently review finished task branches and merge them into main one at a time, with full checks and an end-to-end browser run.
argument-hint: "[merge] [task files or branch names — defaults to all tasks with a filled Handoff]"
disable-model-invocation: true
---

Integrate: $ARGUMENTS

1. List the task branches (`git worktree list`, `git branch`) and match them to docs/tasks/ files. Skip any whose Handoff isn't filled in, and say so.
2. **Review each branch independently, every time,** even if the task session says it was reviewed. The reviews have no dependencies on each other, so run them in parallel.
   - Give each branch **two reviewers, from two angles,** in parallel. Each gets: `git diff main...<branch>`, the task file, its Handoff (check results, e2e results, deviations) and the spec.
     - **Spec conformance:** does it do what the spec and task decided? Every acceptance criterion met and tested, no decisions contradicted, nothing extra built.
     - **Standards:** correctness, security (security-sensitive tasks get explicit threat checks), test strength, glossary names, design (deep modules, no duplication), Gotchas respected.
   - Merge both reports, combining findings both reviewers raised.
   - Check scope with `git diff --stat main...<branch>` against the owned paths. Test files count as owned.
3. **Summarize each branch:** verdict, findings, and any edits outside its owned paths.
   - Fix small issues here, on the branch, with a commit. Send bigger ones back to that task's session.
4. **Approval to merge.** Merge without asking only if the user passed `merge`, or docs/guardrails.md pre-approves local merges when everything is green. Otherwise show the summary and **ask**.
5. **Merge one branch at a time**, in dependency order, with `--no-ff`. After each merge, run all checks, the build and e2e. If something breaks, stop and report instead of piling on more merges.
6. **Run the combined flow.**
   - Write or extend an e2e test that crosses the tasks' boundaries, e.g. landing → signup → app, or two users kept apart.
   - Run it, and verify anything a reviewer couldn't check without a browser.
7. **Update the shared docs.**
   - Move each Handoff's notes into progress.md, architecture.md (Decisions, Gotchas, Assumptions) and the requirements checkboxes.
   - Mark the task files done.
   - Remove merged worktrees (`git worktree remove`). Tell the user which branches can be deleted.

Report: what was merged, check and e2e results after each merge, the combined-flow result, unresolved findings, and the cleanup done.

---
name: handoff
description: End-of-session save point — record verified state and the next step in docs/progress.md so a fresh session can pick up instantly.
disable-model-invocation: true
---

1. Run `git status` and `git log --oneline -10`. Note any uncommitted work and ask whether to commit it. Run `git worktree list` and mention any leftover worktrees.
2. Run the checks and e2e from CLAUDE.md so the state you record is verified, not assumed.
3. Rewrite docs/progress.md (replace, don't append) with:
   - **Working now:** verified features (short)
   - **In progress:** what's half-done, on which branch
   - **Blockers / known bugs**, and decisions waiting on the user
   - **Next step:** one concrete action, written as "Type: `<exact command>`" on its own line (e.g. a ready-to-paste `/build ...`), followed by what it covers. Claude can't start user-only skills itself, so a fresh session asked to "continue" can only hand this command back. **If any Assumption in docs/architecture.md breaks in the next step** (e.g. deploying, adding users), name it here.
   - **Last checked:** date, commit hash, check and e2e results
   - **Maintenance:** copy it over unchanged. Only /retro and /architecture-review write it. Suggest `/retro` or `/architecture-review` only from its dates and milestones (or `git log --grep`, if the section is missing), never from memory.
4. Update docs/architecture.md only if the structure, a decision, a Gotcha or an Assumption changed.

Keep it under ~45 lines. Put a blank line before every list and start numbered lists at `1.`, or the formatter merges them into one line. No secrets, no copy of git history.

---
name: handoff
description: End-of-session save point — record verified state and the next step in docs/progress.md so a fresh session can pick up instantly.
disable-model-invocation: true
---
1. Run `git status` and `git log --oneline -10`. Note any uncommitted work and ask whether to commit it.
2. Run the checks from CLAUDE.md so the state you record is verified, not assumed.
3. Rewrite docs/progress.md (replace, don't append) with:
   - **Working now:** verified features (short)
   - **In progress:** what's half-done, on which branch
   - **Blockers / known bugs**
   - **Next step:** one concrete action, ideally a ready-to-paste `/build ...`
   - **Last checked:** date, commit hash, check results
4. Update docs/architecture.md only if the structure or a key decision changed.

Keep it under ~40 lines. No secrets, no copy of git history.

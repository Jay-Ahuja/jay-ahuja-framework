# Guardrails
What is enforced, what is pre-approved, and what is only an instruction.

## Enforced by .claude/settings.json
- **Blocked:** reading `.env` files, force-pushing.
- **Needs your approval each time:** push, merge, rebase, `reset --hard`, `rm -rf`.
- **Pre-approved:** read-only git commands, add and commit. Bootstrap adds the project's check, build, e2e and seed commands.

## Merging into local main
<!-- Pick one. /review-integrate reads this. -->
- [x] Ask me before merging (default).
- [ ] Merge task branches into **local** main without asking when every review says ship and all checks, build and e2e pass. Never push.

You can also approve a single run with `/review-integrate merge`.

## Instructions only (not enforced)
- File ownership in parallel mode. Worktrees keep checkouts separate, and review-integrate checks each diff against its owned paths. Agents could still edit other files.
- "Ask before major changes." Rely on reviewing plans and diffs.

## Rules of thumb
- Review permission and hook changes before adding them. Don't add hooks you haven't tested.
- Never give agents production credentials. Use local or test services.
- Worktrees aren't sandboxes: they share your machine. Give each one its own port and test database (task files have an Environment section).
- CI (added by bootstrap) runs lint, typecheck, unit tests, build and e2e on every pull request, so "it passed" means something.

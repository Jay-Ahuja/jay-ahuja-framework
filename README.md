# AI Development Template

**New here? Read [docs/GUIDE.md](docs/GUIDE.md): every step from your first prompt to deployment.**

A Claude Code workflow for a solo developer shipping polished apps quickly. Stack-agnostic until bootstrap picks one.

## Daily use

| Command                        | When                                                                                                                             |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- |
| `/bootstrap-project <idea>`    | Once per new app: scope, stack, scaffold, unit + browser tests, seed data, CI, fresh-clone check                                 |
| `/interview <idea or feature>` | **Plan first:** grills you until every decision is made, then writes a detailed spec with milestones in `docs/specs/`. No code   |
| `/build <feature>`             | **The default loop:** plan, implement, unit + e2e tests, update docs, independent review, commit                                 |
| `/debug <symptom>`             | Something's broken: reproduce, root-cause, test, fix                                                                             |
| `/polish [area]`               | Before showing anyone: screenshots of every state, mobile + dark, accessibility, perceived speed                                 |
| `/handoff`                     | End of session: save the verified state and next step                                                                            |
| `/retro [since]`               | After a session or milestone: finds what slowed you down or let bugs through and proposes fixes to the rules, skills and harness |
| `/architecture-review`         | Every few milestones: the 3–5 structural changes that make the code easier to change next                                        |
| `/deploy [host]`               | Going live: production fixes, an account-steps wizard, push (with approval), live smoke tests                                    |
| `/explain-code <target>`       | Understand what was built, or review it with confidence                                                                          |

A typical session: `claude`, then `/build ...` a few times, `/polish`, `/handoff`.

## Parallel mode (opt-in)

Use it only when a feature clearly splits into independent parts, like a landing page vs. a settings screen. If the parts would touch the same schema, routes or layout, use `/build` instead.

1. `/parallel-plan <feature>`: checks that it splits, does the shared groundwork first, then writes task files with owned paths.
2. In a separate terminal for each task: `claude --worktree <slug>`, then `/implement-task docs/tasks/<NN>-<slug>.md`.
3. Back on main: `/review-integrate` independently reviews every branch, merges them one at a time with checks after each, then runs a browser test across the combined flow. Add `merge` to skip the approval prompt, or pre-approve local merges in docs/guardrails.md.

Each task file has an Environment section with its own port and test database. Two or three agents at once is plenty to supervise.

## What's inside

- `CLAUDE.md`: commands, workflow and rules, loaded every session
- `.claude/settings.json`: permissions (see docs/guardrails.md)
- `.claude/agents/reviewer.md`: read-only reviewer subagent used by /build and parallel mode
- `.claude/rules/`: path-scoped rules for frontend, backend and tests (bootstrap fixes the globs)
- `.claude/skills/`: the commands above
- `docs/`: requirements, architecture (preferred default stack, **Gotchas**, **Assumptions**, decisions), progress, guardrails (including the merge policy), task template

## How testing works in a bootstrapped app

- `npm run check`: lint, typecheck and unit tests, with zero warnings.
- `npm run e2e`: Playwright in a real browser. It starts the app itself on its own port with a fresh database each run, so there are no leftover servers or stale data.
- `npm run db:seed`: realistic sample data, created through the app's own migrations.
- CI runs all of it on every pull request. Bootstrap proves a fresh clone passes before handing over.

## What changed in v3

See CHANGELOG.md: built-in browser testing, Gotchas and Assumptions, a standard review brief, and parallel-mode fixes, all from a real end-to-end run.

## Setup

Optional but recommended: fill in **Preferred default stack** in docs/architecture.md, so every new app starts from the same setup.

To publish as a GitHub template (with the GitHub CLI installed and logged in):

```sh
git init -b main
git add .
git commit -m "Initialize AI development template"
gh repo create ai-dev-template --private --source=. --remote=origin --push
gh repo edit --template
```

For a new app, use GitHub's "Use this template" button, clone it, then run `claude` and `/bootstrap-project`.

# AI Development Template
A Claude Code workflow for a solo developer shipping polished apps quickly. Stack-agnostic until bootstrap picks one.

## Daily use
| Command | When |
|---|---|
| `/bootstrap-project <idea>` | Once per new app: scope, stack, scaffold, commands, CI |
| `/build <feature>` | **The default loop:** plan, implement, check, review, commit, update progress |
| `/debug <symptom>` | Something's broken: reproduce, root-cause, test, fix |
| `/polish [area]` | Before showing anyone: every state, mobile, accessibility, copy |
| `/handoff` | End of session: save the verified state and next step |
| `/explain-code <target>` | Understand what was built, or review it with confidence |

A typical session: `claude`, then `/build ...` a few times, `/polish`, `/handoff`.

## Parallel mode (opt-in)
Use it only when a feature clearly splits into independent parts, like a landing page vs. a settings screen. If the parts would touch the same schema, routes or layout, use `/build` instead.

1. `/parallel-plan <feature>`: checks that it splits, does the shared groundwork first, then writes task files with owned paths.
2. In a separate terminal for each task: `claude --worktree <slug>`, then `/implement-task docs/tasks/<NN>-<slug>.md`.
3. Back on main: `/review-integrate` reviews each branch and merges them one at a time with checks after each.

Give each worktree its own port and test database. Two or three agents at once is plenty to supervise.

## What's inside
- `CLAUDE.md`: commands, workflow and rules, loaded every session
- `.claude/settings.json`: permissions (see docs/guardrails.md)
- `.claude/agents/reviewer.md`: read-only reviewer subagent used by /build and parallel mode
- `.claude/rules/`: path-scoped rules for frontend, backend and tests (bootstrap fixes the globs)
- `.claude/skills/`: the commands above
- `docs/`: requirements, architecture (including your preferred default stack), progress, guardrails, task template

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

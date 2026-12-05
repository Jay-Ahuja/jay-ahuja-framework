---
name: bootstrap-project
description: Set up a new app from this template — scope, stack, scaffolding, commands, permissions and first milestone.
argument-hint: <app idea>
disable-model-invocation: true
---
Idea: $ARGUMENTS

1. **Interview** in one message, max ~6 questions: who it's for, the core thing it must do, must-haves for v1, non-goals, where it will run, anything already decided. Skip what's already clear.
2. **Stack.** If docs/architecture.md lists a preferred default stack, use it unless the idea clearly needs something else. Otherwise propose one simple, well-supported stack with one line of reasoning per choice.
3. **Propose** in one message: requirements (goals, non-goals, acceptance criteria for v1), stack, folder structure, the first milestone as 3–6 `/build`-sized steps. **Wait for approval.**
4. **Scaffold** with the stack's official tooling. Keep it minimal. Verify it runs.
5. **Wire up the workflow:**
   - Fill the Commands section of CLAUDE.md with exact, tested commands.
   - Add those commands to `allow` in .claude/settings.json (e.g. `"Bash(npm run test:*)"`).
   - Update the `paths:` globs in .claude/rules/ to match the real folder layout.
   - Add a basic CI workflow that runs lint, typecheck, test and build on pull requests.
   - Fill docs/requirements.md and docs/architecture.md; set docs/progress.md to "scaffolded" with the first milestone as next steps.
6. Run all checks, then make an initial commit.

Report: what was set up, the commands, check results, and the first `/build` to run. Never invent results.

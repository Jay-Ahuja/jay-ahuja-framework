# Contributing

Thanks for helping improve the template. One rule matters more than the others: **every change is checked on a real project**, not just read through. This template's history is full of instructions that read well and failed the first time they ran.

## What makes a good change

- **It starts from a real problem.** A command did the wrong thing, a bug slipped past a test or review, or time was lost. `/retro` in your app writes these to `docs/retro-for-template.md`, which is a good place to start.
- **The fix is in the environment,** not a reminder to "be more careful": a skill step, a rule, a hook, a check, a reference file.
- **It's small and specific.** Name the exact file and the exact text.

## How to make one

1. Open an issue first for anything bigger than a wording fix ("New skill or improvement").
2. Make the change on a branch. Keep skills short, with numbered steps, a stopping point where the user decides, and a fixed report at the end.
3. **Verify it in a real app** made from this template (or the Shelf example). Say in the PR what you ran and what happened.
4. Run the template's own checks:
   ```sh
   node scripts/template/check.mjs
   node --test tests/template/*.test.mjs
   bash tests/template/harness-smoke.sh   # only if docs/reference/ changed; takes a few minutes
   ```
5. Add a CHANGELOG entry under `## [Unreleased]`: what changed, and the problem that prompted it.

## Writing skills

- **Frontmatter:**
  - `name` must match the folder.
  - `description` says when to use the skill.
  - Quote any value that starts with `[`, or YAML reads it as a list. The check catches this.
- **Slash commands only you should run** (anything that writes code, merges or deploys) get `disable-model-invocation: true`. **Techniques other skills reuse** get `user-invocable: false` (like `grilling`).
- **A user-invoked skill never runs another user-invoked one.** Put the shared part in a background skill instead.
- **Point at files that exist.** The check fails on a backticked path that doesn't.
- **Be clear about what's enforced and what's only asked.** If something must never happen, enforce it in `settings.json`, the git-guard hook or CI, not in prose alone.

## Where things live

`template.json` is the map. **templateOnly** files never reach apps. **managed** files are kept in sync by `/template-sync`. **merged** files are partly the app's, so changes to them reach apps as diffs to fold in, never as overwrites. A new file belongs in one of these lists, or it belongs to apps. (The template's own LICENSE and CHANGELOG are template-only, so they don't become each app's. Apps carry `.claude/LICENSE` for the template files they contain.)

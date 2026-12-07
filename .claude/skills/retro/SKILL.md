---
name: retro
description: After a session or milestone, find what slowed the work down or let bugs through, and propose concrete fixes to the environment (Gotchas, rules, skills, settings, test harness), most severe first. Marks which fixes belong in the template repo.
argument-hint: "[since <commit or date> — defaults to this session, else the last 20 commits]"
disable-model-invocation: true
---

Retro on: $ARGUMENTS

The goal isn't a diary. It's to change the environment so the same problem can't cost time again.

## 1. Gather evidence (read-only)

Start by checking the template version in CLAUDE.md against the template's CHANGELOG, if you can reach it. A problem the template has already fixed becomes "copy the template's fix", not a new proposal.

Use whatever exists, in this order. With no conversation history (a new session), rely on git, reviews and docs, and say which checks you couldn't do.

1. **This conversation:**
   - failures and their causes
   - wrong assumptions
   - tests that failed because the _test_ was wrong
   - things you had to look up twice
   - approval prompts that interrupted routine work
   - questions the user had to answer twice
2. **Git:** `git log --stat` for the range. Look for fix-up commits ("fix review findings", reverts), and files that were edited many times.
3. **Reviews:** reviewer findings in the reports, especially repeats of the same kind of finding across builds.
4. **Docs:** what was added to Gotchas, Assumptions and the spec's Decision log in the range, and what _should_ have been added but wasn't.

## 2. Find the problems

For each, say:

- **what happened**, with evidence (a commit, a quote, a test name)
- **what it cost:** time, a bug that shipped, or a bug caught late
- **the root cause in the environment:** a missing rule, a vague skill step, a missing Gotcha, a test-harness gap, a missing permission, an unclear spec

"Claude made a mistake" is not a root cause. Ask what would have prevented it.

## 3. Propose fixes, most severe first

Severity: **high** means a bug reached main or the user, a large amount of time was lost, or you found a **latent hazard** that could damage data or production even though it hasn't yet. **Medium** means it was caught by a test or review but cost a cycle. **Low** means friction.

For each, give the exact change:

- the file to edit, and the text to add or replace
- or a new test, a new Gotcha line, or a settings change

Mark each fix as either:

- **project:** only this app (a Gotcha, a spec correction, a seed fix)
- **template:** every future app would hit this (a skill step, a rule, a reference-harness change). Put these in a short list at the end, ready to apply to the template repository.

Keep it to the fixes that matter: 3–8 is typical. "No changes needed" is a valid result.

## 4. Apply

Show the list, then **ask** which fixes to apply. Apply the chosen _project_ fixes and commit them: `chore(retro): <summary>`. For _template_ fixes, write them to `docs/retro-for-template.md` (append, dated) so they can be copied into the template repository. A fix marked **both** gets both: applied here, and written down for the template. Don't edit the template from here.

**Record the run** in the **Maintenance** section of docs/progress.md, even when nothing changed: replace this skill's line with the date, the short commit hash, and the milestone it followed. If the section is missing, add it before **Last checked**. That line is how later sessions know when it last ran; they don't remember. Commit it with the retro's fixes.

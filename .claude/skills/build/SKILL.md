---
name: build
description: Default loop for building a feature or change end to end in one session — plan, implement, test (unit + browser), update docs, independent review, commit.
argument-hint: <what to build> | <docs/specs/file.md> milestone <n>
disable-model-invocation: true
---

Build: $ARGUMENTS

1. **Orient.**
   - Record the base: `git rev-parse --short HEAD`.
   - Read docs/progress.md, the Gotchas and Assumptions in docs/architecture.md, and only the code this touches.
   - **An acceptance criterion that rests on third-party behaviour nobody has observed is an assumption, not a fact.** Mirror it into architecture.md's Assumptions and say it is unverified until a real run. Writing it only as an AC makes it read as settled, and the code, the tests and later milestones all get built on it.
   - **If a spec covers this work** (the argument names one, or `docs/specs/` has an approved spec for it), read it. Its decisions, flows, edge cases and the milestone's acceptance criteria define the scope; don't re-ask what it already decided. If building shows the spec is wrong or incomplete, stop, propose the change, and record it in the spec's Decision log.
   - **With no spec:**
     - If the request is vague in a way that changes what you'd build, ask up to 3 short questions.
     - If it's big or has open product decisions (new flows, data model changes, permissions, more than ~8 files), recommend `/interview` first. Proceed only if the user says so.
2. **Plan briefly** in chat: files to touch, approach, how you'll verify it (which unit tests, which e2e test). If it touches more than ~8 files, changes the data model, or adds a significant dependency, stop and get approval. If it clearly splits into independent parts, suggest `/parallel-plan` instead.
3. **Build test-first, one vertical slice at a time** (red → green → refactor):
   1. **Red:** write the test for the next behaviour (unit for logic, e2e for anything a user sees or clicks). Run it, and confirm it fails **for the right reason**: the behaviour is missing, not a typo or import error. Make sure it exercises and asserts _every_ behaviour its title names.
   2. **Green:** write the least code that makes it pass.
   3. **Refactor** with the tests green: names from docs/GLOSSARY.md, no duplication. Then run checks and make a local commit.

   Each slice should cut through the real stack: start with the happy path end to end, then edge cases and states. Purely visual styling can be tested after. Follow `.claude/rules/`.

4. **Verify for real.**
   - All tests green, including failure paths. The red step already proved the key tests can fail; for any test written after the code, break the key line once to prove it.
   - If UI or routes changed:
     - add or extend a test in `e2e/` (seed through the db fixture when the feature needs history)
     - run `npm run e2e -- --repeat-each=2`
     - save screenshots of the changed screen at the app's real viewport(s) to `test-results/screenshots/` with a committed `e2e/screenshots.spec.ts` that also asserts the layout fits each viewport, so the reviewer can regenerate them. Keep them out of Playwright's `outputDir`, which it empties at the start of every run.
   - If a test fails, prove whether the app or the test is wrong before changing either.
5. **Update docs before review**, in the last commit:
   - progress.md: what now works, and **rewrite Next step**: remove what you just finished and name the next milestone. Suggest `/retro` or `/architecture-review` only from the **Maintenance** section's dates and milestones (or `git log --grep`, if the section is missing), never from memory. Leave the Maintenance section as it is. (Lists start at `1.` after a blank line, or the formatter merges them into one line.)
   - any test count you write down comes from the runner (`npm run e2e -- --list`, or the run's own summary), never from a remembered number
   - the requirements checkboxes, and the spec's acceptance criteria
   - anything built differently from the spec (data shape, flow, copy) goes in the spec's Decision log and its text, not only in architecture.md
   - in architecture.md, any new Decision, **Gotcha** (anything that surprised you) or **Assumption** (true now, breaks later)
   - in GLOSSARY.md, any new domain term
6. **Review.** Spawn the `reviewer` subagent with this brief:
   - base commit (from step 1) and the goal, plus the spec path and milestone, if any
   - checks and e2e run, with their actual results
   - screenshot paths, if any
   - focus areas (the riskiest parts)

   Fix blockers and should-fixes, then re-run the checks. Add any assumptions it spots to the Assumptions section. **If the reviewer can't be spawned**, say so plainly in your report. Don't present a self-review as a review.

7. Commit the fixes.

Report:

- What was built, and how to try it
- Commits made
- Checks, e2e and their actual results
- Reviewer findings you fixed or left, and why
- Suggested next step (often `/polish` for UI work)

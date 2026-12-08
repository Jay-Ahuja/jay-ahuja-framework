---
name: architecture-review
description: Every few milestones, find where the codebase is decaying (shallow modules, duplicated logic, tangled responsibilities, names drifting from the glossary) and propose the few changes worth making. Read-only until the user picks one.
argument-hint: "[area or folder — defaults to the whole app]"
disable-model-invocation: true
---

Review: $ARGUMENTS

AI-built code decays fast: every feature adds a little duplication and a few leaky helpers. This pass finds the **few changes that make the codebase easier to change next time**, not a list of every nitpick.

**What this skill may write:** only the report (`docs/reviews/…`), new lines in docs/architecture.md (Gotchas, Decisions) and its own line in the Maintenance section of docs/progress.md. No source, test or config changes.

## 1. Scan (read-only)

For a broad scan, use Explore subagents in parallel if you can start them; if not, use grep, find and git yourself. Then read the hotspots yourself.

**If an input is missing,** say so in the report and carry on. With no `docs/GLOSSARY.md`, check only for internal consistency (two words for one thing). With no specs, rank payoff against the next step in docs/progress.md and the Assumptions. Look for:

- **Shallow modules:** wrappers that only forward calls, and interfaces nearly as big as their implementations. Good modules are **deep**: a small interface hiding a lot of behaviour.
- **Duplicated logic:** the same rule (validation, formatting, a permission check, date maths) in several places, likely to drift apart.
- **Tangled responsibilities:**
  - UI components that hold business rules or query the database
  - a file doing three jobs
  - Server Actions or API handlers with logic that belongs in `lib/`
- **Leaky seams:** callers that must know internals (call order, magic strings, table shapes).
- **Names:** code, UI copy and tests that drift from docs/GLOSSARY.md, or two words for one thing.
- **Change hotspots:** `git log --format= --name-only --no-renames -- app lib components src | sort | uniq -c | sort -rn | head -20`. Adjust the folders to the code paths; leave out docs, and drop paths that no longer exist. Files that change in most commits are where complexity costs the most.
- **Test gaps:** important logic with no unit test, or behaviour tested only through slow e2e tests.
- **Gotchas worked around in more than one place** that one helper could fix once.

## 2. Pick the few that matter

Choose the **3–5 opportunities** with the best payoff, considering how often the code changes and how likely a bug is there. For each, give:

- **the problem,** with `file:line` evidence
- **the proposed shape:** the deeper module, the single home for the rule, the new seam. Name the interface in a few lines.
- **payoff:** what gets easier or safer, and which upcoming milestones (from the specs) benefit
- **cost and risk:** files touched, rough size, and what could break
- **how to verify:** the existing tests that must stay green, plus the new tests to add

## 3. Report and choose

Write the report to `docs/reviews/architecture-<YYYY-MM-DD>.md`, ranked, with an overview table (opportunity · payoff · cost · risk), and commit it. Show the table in chat and ask which one to do.

- A small one becomes `/build refactor: <opportunity>`: behaviour unchanged, all tests green before and after.
- One that changes product behaviour or the data model goes through `/interview` first.

Don't change code in this skill. Add any lasting Decision or Gotcha it reveals to docs/architecture.md.

**Record the run** in the **Maintenance** section of docs/progress.md, even when nothing changed: replace this skill's line with the date, the short commit hash, and the milestone it followed. If the section is missing, add it before **Last checked**. That line is how later sessions know when it last ran; they don't remember. Link the report. Commit it with the report.

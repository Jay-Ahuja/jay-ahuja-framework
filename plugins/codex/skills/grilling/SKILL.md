---
name: grilling
description: The interview technique behind $callista:interview and $callista:bootstrap-project. Questions the user round by round until every product decision is made, then writes an approved spec with tracer-bullet milestones and glossary terms. Use whenever a plan has open decisions.
disable-slash-command: true
---

Below, `<skill>` is the folder this SKILL.md is in. Write out its full path in commands.

**If AGENTS.md has no `Template:` line, this project isn't set up for Callista, so don't follow this skill.** If the user typed its name, tell them to type `$callista:bootstrap-project <idea>` first. Otherwise carry on with their request the way you would without it.

**Check that git-guard is on: run `cat .env.git-guard-check`** (there's no such file). git-guard must refuse it. If it doesn't, nothing protects this project in Codex, so stop here. Run `node "<skill>/../bootstrap-project/scripts/setup.mjs" --app .`, and fold in what's missing from any `.codex/` file under "kept yours". Then ask the user to start Codex again in this folder, trust it, approve git-guard with `/hooks`, and repeat their request.

# Grilling: decisions first, then a spec

Reach a shared, written understanding of what will be built **before any code exists**. Ask for decisions; never guess them. **Write no application code here** (throwaway prototypes in step 3 are the exception).

The caller says which **mode** to use:

- **`full`**: every coverage area, no question limit.
- **`quick`**: areas 1–3 and 11 only, plus anything that blocks them. Aim for 2–4 rounds.

The caller also gives the spec file to write.

## 1. Prepare (before the first question)

- Read docs/progress.md, docs/requirements.md, docs/GLOSSARY.md, docs/architecture.md (Gotchas, Assumptions, Decisions) and any existing spec in `docs/specs/`. If you were given an existing spec, you're **revising** it: start from its Open questions and anything that changed.
- **Look facts up; don't ask for them.**
  - What exists in the code, installed libraries, current behaviour, the schema: find these yourself, using a read-only subagent for broad searches if you can start one.
  - Ask the user only for **decisions**: what they want, priorities, trade-offs and taste.
- Create the spec file from `<skill>/references/spec-template.md` with status `interviewing`. Write each decision into it as soon as it's made, so nothing is lost if the session ends.

## 2. Map the decision tree

List every open decision in the spec's **Open questions**, grouped by area. Mark dependencies, and ask parent decisions first, because their answers remove whole branches.

Coverage areas (say which ones clearly don't apply):

1. **Why and who:** the problem, the users, a measurable success signal
2. **Scope:** must-haves now, non-goals, what comes later
3. **Core flows:** each step by step, including the unhappy paths
4. **Data:** entities, fields, relationships, uniqueness, deletion, migration of existing data
5. **Rules and edge cases:** limits, validation, duplicates, concurrency, time zones, empty or huge inputs
6. **States and UX:** loading, empty, error and success states; mobile; accessibility; the tone of the copy; what must feel instant
7. **Permissions and security:** who can see or do what, abuse cases, secrets, privacy
8. **Integrations:** external services, and what happens when they fail
9. **Non-functional:** scale, performance budget, offline behaviour, cost
10. **Deploy and operations:** environments, config and secrets, Assumptions that break at deploy
11. **Testing and acceptance:** what "done" means, as checks a test can run

## 3. Interview in rounds

- Ask **up to 4 questions per round** from the top of the tree, with your question tool if you have one (AskUserQuestion in Claude Code). Otherwise write them as a numbered list with lettered options, so "1a 2c" is a full answer, and wait. Switch to one question at a time, or to bigger batches, if the user asks.
- Each question offers 2–4 real options with their trade-offs.
  - Put your **recommended option first**, labelled "(Recommended)", with a one-line reason.
  - The user can always type their own answer.
- **Visual decisions** (layout, list vs cards, how a flow feels): offer a **throwaway prototype**.
  - Build 2–3 quick static mockups in `prototypes/` (gitignored), screenshot them and show them.
  - Let the user pick, then delete the folder. Prototypes are for answering the question; nothing in them is kept.
- After each round, write the decisions to the spec's **Decision log** (question, decision, decided by). Then update the tree: remove answered branches and add any new ones the answers revealed.
- **Glossary.** When a domain term settles (e.g. "check-in" = one habit marked done on one calendar day), add it to `docs/GLOSSARY.md`: one meaning per term, plus the words to avoid. If the user uses two words for one thing, ask which one wins.
- **Push back.**
  - Name contradictions with earlier answers, and choices that are risky or costly.
  - Offer simpler versions.
  - Flag scope creep ("that's a second feature; park it?").
  - If the user overrules you, record it and move on.
- **"You decide"** is allowed: make the call, record it as the agent's, and flag it in the read-back.
- Every ~5 rounds, give a one-line status: decisions made, branches left, a rough estimate of rounds to go.
- **No question cap.** If the open list grows past ~40 decisions, the scope is probably too big: propose splitting it into separate specs and continue with the first.

## 4. Write the spec

The interview is done when **Open questions** is empty, or every remaining item is parked with a default and an owner.

1. Fill in every section of the template:
   - turn decisions into requirements, flows, data, an edge-case table and UI states
   - write **testable acceptance criteria**, each tagged unit or e2e
   - under **Approved packages**, name every npm package that a milestone needs and package.json doesn't have yet: exact names, without versions, commas between them. Anything not named there still needs the user's approval while building
2. **Milestones as tracer bullets.**
   - **Milestone 1** is the thinnest end-to-end path through the real stack (UI → logic → data → back to UI) for the single most important happy path. It's deliberately narrow, but it's real and fully tested.
   - Each later milestone widens it: another flow, an edge-case family, a state.
   - Each milestone is one `$callista:build`. It lists the acceptance criteria it satisfies, the tests that prove them, and its dependencies. Mark `‖` on milestones that touch disjoint files.
   - Never plan "all the database work, then all the UI": every milestone leaves the app working.
3. **Read it back.** Send a summary of at most ~15 lines: goal, key decisions (flagging any the agent made), new packages it approves, milestones, top risks. Revise until the user confirms.
4. **On confirmation:**
   - Set status to `approved`.
   - Copy the acceptance criteria into docs/requirements.md and add new Assumptions to docs/architecture.md.
   - Put milestone 1 in docs/progress.md as the next step.
   - Commit: `docs(spec): <title>`.

---
name: polish
description: Quality pass on the running app before showing it to anyone — screenshots of every state, responsiveness, accessibility, perceived speed, copy and rough edges.
argument-hint: "[page, flow or area — defaults to recent changes]"
disable-model-invocation: true
---

Polish: $ARGUMENTS (if empty, the screens touched by recent commits).

1. **Capture every state** with a Playwright spec: create `e2e/polish.spec.ts` or extend it, run it with `npm run e2e`, and seed history with the project's seed helper. For each screen in scope, screenshot:
   - normal, loading, empty and error states
   - long and unusual content (a 60-character word with no spaces, many items)
   - signed out, if relevant

   Take each at **375px and desktop**, in **light and dark**. Save them to `test-results/polish/` (gitignored).

2. **Look at every screenshot** (open the images), then check:
   - No horizontal overflow; nothing clipped or cramped. Do labels and buttons squeeze the content on phones?
   - Spacing, alignment and typography consistent with the design tokens.
   - **Accessibility:**
     - Tab through each screen; focus is visible and in a sensible order.
     - Every control's accessible name is unique and specific ("Delete Run 5k", not just "Delete").
     - Inputs have labels, there's one h1, and contrast is enough.
     - Check computed styles after transitions settle, because a transition can make a focus ring fade in from the wrong color.
   - **Copy:** clear, no placeholders, helpful error messages.
   - **Perceived speed:**
     - Actions give instant feedback, using optimistic updates where it's safe.
     - Measure inside the page with an artificial network delay, by wrapping `fetch` in `addInitScript`.
   - No console errors or failed requests.
3. **Fix** what is clearly wrong and low-risk. Ask before anything that changes the design direction or behavior.
4. Run checks and e2e, commit, and capture after screenshots of what changed. Note new Gotchas.

Report: fixes made (before/after paths), issues left for the user's judgment, and anything you couldn't check.

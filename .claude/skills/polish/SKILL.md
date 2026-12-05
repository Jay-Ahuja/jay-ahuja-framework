---
name: polish
description: Quality pass on the running app before showing it to anyone — visual check of every state, responsiveness, accessibility, copy and rough edges.
argument-hint: [page, flow or area — defaults to recent changes]
disable-model-invocation: true
---
Polish: $ARGUMENTS (if empty, the screens touched by recent commits).

1. **Run it.** Start the dev server from CLAUDE.md. Open it with an available browser tool (Claude in Chrome, a Playwright MCP, or similar). If there is no browser tool, say so, then do a code-only pass and list what the user should check by eye.
2. **Walk every state** for each screen in scope, taking a screenshot of each: normal, loading, empty, error, long or unusual content, signed out if relevant.
3. **Check:**
   - Layout at mobile (~375px) and desktop widths; no overflow or clipped text
   - Spacing, alignment and typography consistent with the existing design tokens
   - Keyboard navigation, visible focus, labels on inputs, alt text, contrast
   - Copy: clear, consistent, no placeholder or lorem text, helpful error messages
   - Console errors and failed network requests
   - Perceived speed: obvious slow spots, layout shift, missing feedback on actions
4. **Fix** what is clearly wrong and low-risk. Ask before anything that changes the design direction or behavior.
5. Run checks, commit, and take after screenshots of what changed.

Report: a short list of fixes made (before/after where useful), issues left for the user's judgment, and anything you could not check.

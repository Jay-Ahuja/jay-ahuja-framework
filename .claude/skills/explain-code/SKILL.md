---
name: explain-code
description: Explain how a piece of code works, for learning and for reviewing AI-written code with confidence.
argument-hint: <file, feature or "last commit">
---

Explain: $ARGUMENTS (for "last commit", use `git show HEAD`).

1. **Big picture first:** what it does and where it sits in the app, in 2–3 sentences.
2. **Walk the flow:** follow the data from input to output, pointing to `file:line`. Explain the parts that aren't obvious, not every line.
3. **Why this way:** the design choices, the tradeoffs, and one realistic alternative.
4. **How it's checked:** which tests cover it, and what isn't covered.
5. **Review lens:** what you'd look for if someone else had written this, plus any real concerns.

Label what you observed in the code versus what you're inferring. Match the depth to the user's question.

End with an optional practice exercise: one small, self-contained change the user could make by hand to test their understanding.

---
name: debug
description: Find and fix a bug methodically — reproduce, locate the root cause, lock it in with a failing test, fix, verify.
argument-hint: <symptom, error message or steps>
disable-model-invocation: true
---
Bug: $ARGUMENTS

1. **Reproduce.** Get it to fail on purpose: run the failing command, test or flow. If you can't reproduce it, say what you tried and ask for the missing detail before changing code.
2. **Locate.** Read the code path and logs. Form a hypothesis, then confirm it with evidence (a log, a test, a minimal repro). Don't guess-and-patch.
3. **Lock it in.** Write a test that fails because of this bug, when practical.
4. **Fix the root cause**, not the symptom. Keep the fix minimal.
5. **Verify.** The new test passes, the original repro is fixed, and the full checks pass. Check for the same bug pattern elsewhere.
6. Commit with a message naming the bug. Update docs/progress.md if it was a known blocker.

Report: the root cause in one or two sentences, the fix, the test added, the check results, and any similar spots found.

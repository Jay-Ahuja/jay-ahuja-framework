# Security

This template's guardrails (`.claude/settings.json` and the git-guard hook in `.claude/hooks/git-guard.mjs`) are meant to stop an AI agent from doing destructive or irreversible things: force-pushing, skipping checks, deleting history, reading `.env` files. They are guardrails, not a sandbox.

**Found a way around them?** For example, a command spelling that force-pushes without being blocked, or a way to read secrets. Please report it **privately** through GitHub's "Report a vulnerability" (Security tab), not in a public issue. Include the exact command or steps.

Fixes come with a new test case in `tests/template/git-guard.test.mjs`, and a patch release.

Never paste real secrets, tokens or private code into an issue, even if you remove them afterwards.

## What changed and why

<!-- The problem it fixes. Link the issue or the retro entry. -->

## How it was verified

<!-- Every change is checked on a real project, not just read through. -->

- [ ] Tried in a real app (which one, and what happened)
- [ ] `node scripts/template/check.mjs` and `node --test tests/template/*.test.mjs` pass
- [ ] If `docs/reference/` changed: `bash tests/template/harness-smoke.sh` passes
- [ ] A test or check would fail without this change (or: why that isn't possible)

## Release

- [ ] CHANGELOG entry under `## [Unreleased]`, saying what changed and the problem that prompted it
- [ ] Docs updated: `docs/GUIDE.md` and the README if a command was added or its behaviour changed

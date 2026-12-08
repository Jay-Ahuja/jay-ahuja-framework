# Maintaining

How improvements flow, how releases are cut, and what to keep an eye on.

## The improvement loop

```
your apps ── /retro ──▶ docs/retro-for-template.md ──▶ template change (verified) ──▶ release
   ▲                                                                                   │
   └──────────────────────────────── /template-sync ◀────────────────────────────────┘
```

1. **Collect.** After a milestone in any app, `/retro` writes the template-worthy fixes to that app's `docs/retro-for-template.md`.
2. **Fix here.** Make the change in this repo on a branch, and verify it in a real app (see CONTRIBUTING). Add a CHANGELOG entry under `[Unreleased]` with the problem that prompted it.
3. **Release** (below).
4. **Pull it into each app** with `/template-sync`. That's also a test: if an app's sync is painful, the change wasn't packaged well.

## Releasing

1. **The maintainer names the version** — a contributor, human or agent, leaves `VERSION` and the `[Unreleased]` heading alone. These rules guide that choice; they do not make it. Getting this wrong once left `VERSION` claiming 3.5.0 while the release was tagged v3.4.2, and `template-sync` resolves `--to` from the newest tag, so apps saw a version that did not exist.
2. Decide the version from the `[Unreleased]` entries:
   - **patch:** wording and doc fixes
   - **minor:** new skills or rules
   - **major:** an existing app must change something by hand, such as a renamed command, a moved file, or a new required setting
2. Rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD`, add a fresh empty `## [Unreleased]` above it, and set `VERSION` to `X.Y.Z`.
3. Run the checks (`node scripts/template/check.mjs` and the tests; they confirm VERSION matches the CHANGELOG), then commit with the message `release: vX.Y.Z`.
4. Tag and publish. **The tag must match `VERSION` in the commit it points at:** `/template-sync --to vX.Y.Z` looks the version up by tag, so a mismatch makes it fail with "tag not found".
   ```sh
   # tags only if VERSION really is X.Y.Z
   test "$(cat VERSION)" = "X.Y.Z" && git tag -a vX.Y.Z -m "vX.Y.Z"
   git show vX.Y.Z:VERSION   # must print X.Y.Z before you push
   git push origin main --follow-tags
   # release notes = this version's CHANGELOG section
   awk '/^## \[X.Y.Z\]/{p=1;next} /^## \[/{p=0} p' CHANGELOG.md > /tmp/notes.md
   gh release create vX.Y.Z --title "vX.Y.Z" --notes-file /tmp/notes.md
   ```

Tags matter: `/template-sync` uses them to compare versions. Never move or delete a published tag. (GitHub's "Use this template" doesn't copy tags; forks do. That's why the guide recommends forking.)

## Things to watch

| Signal                                                | Meaning                                                                 | Action                                                                                                                    |
| ----------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| The weekly **Harness smoke** run fails                | A new Next.js, Playwright or Vitest release broke the reference harness | Reproduce with `bash tests/template/harness-smoke.sh`, fix `docs/reference/`, add a Gotcha and release a patch            |
| Claude Code changes skill, hook or settings behaviour | Skills can break silently                                               | Re-read the docs for frontmatter fields and hook output, then update `scripts/template/check.mjs` and the git-guard tests |
| The same retro fix shows up in two apps               | The template is missing a rule                                          | That's the next minor release                                                                                             |
| A skill keeps getting longer                          | It's doing two jobs                                                     | Split it, or move the shared part into a background skill (like `grilling`)                                               |

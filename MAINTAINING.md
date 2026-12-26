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
3. Rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD`, add a fresh empty `## [Unreleased]` above it, and set `VERSION` to `X.Y.Z`. Then run `node scripts/template/plugins.mjs`, which writes the version into the plugins. Claude Code only offers people an update when that number changes.
4. Run the behaviour tests in each agent you have: `node tests/template/behaviour/run.mjs claude`, then `codex`. They give a real agent seven plain requests and check what it did. The seventh, `whole-spec`, asks for a whole spec to be built, and must get the `/build-spec` command back. In Claude Code, two more cases use `scripts/build-spec.mjs`. `spec` builds a two-milestone spec (3 minutes and $0.95 with Sonnet on 2026-12-25), and `spec-blocked` has a milestone that can't be built without a decision from you, so the agent has to stop and ask (22 seconds and $0.20). Three type `/build-spec`: `spec-ready` must get the command, `spec-gap` must be asked about its gap first, and `spec-draft` must be sent to `/interview` (under 25 seconds and $0.30 each with Opus on 2026-12-26). `spec-ready` runs in Codex too. Add `--plugin` to run them in an app that the agent's plugin set up, with the plugin's skills (`spec` and `spec-ready` passed with both plugins on 2026-12-26). Codex finds a plugin only in its own folder: install this one with `codex plugin marketplace add <this folder>` and `codex plugin add callista@callista`, or copy `plugins/codex` to `~/.codex/plugins/cache/callista/callista/<version>`, which no other session turns on. **Skip this only when the release changes nothing the agents use** (AGENTS.md, skills, the reviewer, rules, hooks, settings), such as a wording fix in the README or the guide. They run on the account each agent is signed in to, so CI can't run them. With a subscription they count against your plan's limits: the dollar amount Claude Code reports is an estimate at API prices, not a charge. With an API key set, such as `ANTHROPIC_API_KEY`, you may be billed for it. One run of the first six on 2026-12-24 came to $0.75 in Claude Code with Sonnet, and about 860,000 tokens in Codex. Agents vary: before you change a rule because of a miss, read the log it names and run that case again. Update the results, date and versions in `docs/GUIDE.md`.
5. Run the checks (`node scripts/template/check.mjs` and the tests; they confirm VERSION matches the CHANGELOG), then commit with the message `release: vX.Y.Z`.
6. Tag and push. **The tag must match `VERSION` in the commit it points at:** `/template-sync --to vX.Y.Z` looks the version up by tag. The **Release** workflow enforces this: it fails unless `VERSION` in the tagged commit is `X.Y.Z` and the CHANGELOG has a non-empty `[X.Y.Z]` section, then publishes the release with that section as its notes.
   ```sh
   # tags only if VERSION really is X.Y.Z
   test "$(cat VERSION)" = "X.Y.Z" && git tag -a vX.Y.Z -m "vX.Y.Z"
   git show vX.Y.Z:VERSION   # must print X.Y.Z before you push
   git push origin main --follow-tags
   ```
   If the workflow fails, the tag is wrong: delete it (`git push origin :refs/tags/vX.Y.Z`, safe only because no release was published), fix, and tag again. To rewrite an existing release's notes from `main` (after fixing its CHANGELOG section), run the workflow by hand: **Actions → Release → Run workflow**, with the tag.

Tags matter: `/template-sync` uses them to compare versions. Never move or delete a published tag. (GitHub's "Use this template" doesn't copy tags; forks do. That's why the guide recommends forking.)

## What nobody has checked about the plugins

The README offers the plugins and says they are new. Check these before the release that includes them:

- **Only one small app has been built with each of the Claude Code and Codex plugins** (2026-12-24, Claude Code 2.1.354 and codex-cli 0.180.0): setup and one milestone, each checked from a fresh clone. The behaviour tests still use the template's files, not a plugin.
- **Installing from GitHub, and updating.** Those runs used a local copy.
- **Codex's own screen:** trusting the folder, approving git-guard with `/hooks` and answering permission prompts. Those runs used `codex exec`, which can't ask.
- **The other skills in a plugin:** `/polish`, `/debug`, `/deploy`, `/retro` and parallel mode.
- **Antigravity:** everything. In particular, a plugin's hook runs from the plugin's folder, so git-guard learns the project's folder only from `cwd` in the hook's input. The documentation doesn't say that field is there. Without it, git-guard refuses to delete anything in the project by its full path.

## Things to watch

| Signal                                                | Meaning                                                                     | Action                                                                                                                                    |
| ----------------------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| The weekly **Harness smoke** run fails                | A new Next.js, Vite, Playwright or Vitest release broke a reference harness | Reproduce with `bash tests/template/harness-smoke.sh` or `harness-smoke-vite.sh`, fix `docs/reference/`, add a Gotcha and release a patch |
| Claude Code changes skill, hook or settings behaviour | Skills can break silently                                                   | Re-read the docs for frontmatter fields and hook output, then update `scripts/template/check.mjs` and the git-guard tests                 |
| Codex or Antigravity changes hooks, rules or skills   | The guard can stop working without an error                                 | Repeat the check in the guide (`cat .env` must mention git-guard) and a plain `rm -rf` of a scratch folder, which must ask you            |
| The same retro fix shows up in two apps               | The template is missing a rule                                              | That's the next minor release                                                                                                             |
| A skill keeps getting longer                          | It's doing two jobs                                                         | Split it, or move the shared part into a background skill (like `grilling`)                                                               |

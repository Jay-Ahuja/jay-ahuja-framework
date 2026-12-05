---
name: template-sync
description: Pull the latest template improvements (skills, rules, hooks, guide, reference harness) into this app, keeping the app's own customisations. Shows what changed and why, applies safe updates, and merges the rest with you.
argument-hint: "[version, e.g. v3.5.0 — defaults to the newest release]"
disable-model-invocation: true
---

Sync to: $ARGUMENTS

This app was created from the template at some version. "Use this template" copies files once and keeps no link, so improvements made later never reach older apps unless they're pulled in. This skill does that pulling, safely.

## 1. Find the versions

- Read the `Template: <repo URL> vX.Y.Z` line at the top of CLAUDE.md.
  - If it's missing, ask the user for the template's URL and which version the app started from.
  - If they don't know, offer the oldest tag whose files look closest to the app's `.claude/skills/`.
- Clone the template at full depth into a temp folder: `git clone <url> "$TMPDIR/template"`.
- The target version is the argument, or the newest `v*` tag.
- Read the CHANGELOG entries between the two versions (in the template clone; apps don't carry it). They explain **why** each change exists.

## 2. Dry run

```sh
node scripts/template-sync.mjs --template "$TMPDIR/template" --from <app version> --to <target>
```

If this app doesn't have the script yet (it's older than the script), run it from the template clone with `--app .`.

The report sorts every template-managed file (listed in the template's `template.json`) into four groups:

- **safe:** you never changed it, so it can be updated, added or deleted as-is
- **need a decision:** both you and the template changed it
- **merge into your copy:** files that are always partly yours (CLAUDE.md, settings.json, frontend and backend rules, guardrails, .gitignore)
- **already up to date**

## 3. Show the plan, then ask

Before changing anything, give the user one summary:

- the CHANGELOG highlights between the two versions, in plain words
- the counts per group
- for each file that needs a decision: what the user changed, what the template changed, and your recommendation

Ask before applying.

## 4. Apply

1. Run the script again with `--apply`. It writes only the safe changes, and puts review material in `.template-sync/`.
2. **Files that need a decision:**
   - Start from the 3-way draft in `.template-sync/<file>.merged`.
   - Resolve each conflict marker, keeping the user's intent and the template's fix.
   - When the two genuinely can't both be kept, ask.
3. **Files to merge into your copy:**
   - Read `.template-sync/<file>.upstream.diff` and apply its _intent_ to the app's own version.
   - Never paste the template's file over the app's. CLAUDE.md keeps its Commands. `settings.json` keeps the app's `allow` entries, and gains the template's new `ask`, `deny` and `hooks` entries. The rules files keep the app's path globs.
4. Follow any upgrade steps the CHANGELOG calls out, for example "copy `tsconfig.build.json` from the reference harness".
5. Update the CLAUDE.md line to `Template: <url> <target>`, then delete `.template-sync/`.

## 5. Verify and commit

- Run every check, the build and the e2e tests (`--repeat-each=2`). A sync that breaks the app gets fixed or reverted before committing.
- Commit with the message `chore: sync template <from> → <to>`, and list in it what was merged by hand.
- Report:
  - what changed for the user (new commands, new rules)
  - anything left to do by hand
  - the check results

Never push.

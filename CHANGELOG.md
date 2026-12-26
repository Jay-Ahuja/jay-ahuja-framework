# Changelog

All notable changes to this template. Versions follow [Semantic Versioning](https://semver.org/):

- **patch:** wording and doc fixes
- **minor:** new skills or rules
- **major:** changes an existing app must adapt to

Each entry says what changed and the real problem that prompted it. Apps record their version in AGENTS.md (CLAUDE.md before v4); `/template-sync` uses these entries to explain an upgrade.

## [Unreleased]

### Building a whole spec unattended (in progress)

`/build` does one milestone per run, so someone has to come back and start each one by hand. These are all eight steps in `docs/specs/01-unattended-build.md`. One real spec of four milestones or more, in an app of the maintainer's own, comes before the release.

- **`/build-spec` gets a spec ready, and gives you the command.** Only you start it. It reads each milestone the way its builder will and asks you about what the spec leaves open, since nobody can answer during the run. Your answers go in the spec's Decision log. It checks that each package a milestone needs is approved, that the Install command and the allow list fit, and where the run starts. Then it prints one command for your own terminal, and doesn't run it. AGENTS.md lists it with the commands only you start, and `/interview` mentions it when it hands off.
- **A script that builds every milestone of an approved spec** (`scripts/build-spec.mjs`): a new branch, and a new Claude Code session with `/build` for each milestone. It doesn't take a session's word for it. A milestone is done when the script's own run of the checks, the build and the browser tests passes, there are new commits, nothing is left uncommitted, the session's record shows that a reviewer finished, and none of your other branches moved. It never pushes, and what you forbid in your own Claude Code settings stays forbidden.
- **It doesn't start on shaky ground:** a spec that isn't approved or has open questions, a milestones table it can't read, uncommitted changes, commands that are still `TODO`, checks that already fail, or another run that's going in the same folder.
- **It repairs what isn't done.** A new session gets what's wrong, with the output of the checks that failed, and the script checks everything again. After two repairs it stops (`--repairs` changes that). All the work goes to a branch of its own, `build-spec/<spec>-m<n>-failed`, and the run's branch goes back to the last good milestone. Nothing is deleted, and files you had ignored, such as `.env`, stay where they are.
- **A session can't make its own checks pass.** The run stops when one changed the agents' files, the Git hooks, the Commands in AGENTS.md, or a script or file that those commands execute.
- **However it stops, the same command goes on.** After Ctrl+C, a failure, a question for you or a crash, unfinished work goes to that branch of its own, and the next start begins at the first milestone that isn't done. It prints the command. `--from 2` starts at milestone 2, when you built the first one yourself.
- **It has time limits:** 90 minutes for a session, 8 hours for the run and 30 minutes for a check (`--session-minutes` and `--hours` change the first two). A session that takes too long counts as a failed try.
- **At your plan's usage limit it waits for the reset** when that's within the run's hours, and then goes on with the same milestone, without using a repair. When your sign-in ends, it stops with the command to sign in. It warns before it starts when that may happen during the run.
- **It ends what a session left running,** also a server whose own command has ended, before it checks the work. On a Mac it keeps the computer awake while it runs, but a laptop still sleeps when you close it.
- **It asks you about big decisions, and tells you about small ones.** When the spec doesn't settle something about the data model, permissions or security, or a milestone can't be built without going against it, the run stops with the question and a suggestion. For something small, such as wording, a session picks the simplest option and writes it in the spec's Decision log. The summary starts with those.
- **It only installs packages that you approved.** The spec template has a new line for them, **Approved packages**, and `/interview` fills it in. Any other name in a `package.json` stops the run, however it got there.
- **It lists what a session wasn't allowed to do,** with the line for `.claude/settings.json` that would allow it, or the reason that no line would.
- **It warns about what the checks can't see:** tests that are gone or skipped, a check that failed and then passed though nothing had changed, changed test helpers and settings of the test, lint and build tools, and files you had ignored that are in Git now.
- **After the last milestone, a reviewer gets the whole branch,** and one session fixes its blockers and should-fixes. Then every check runs again. Fixes that break a check, or that a session may not make, go to `build-spec/<spec>-review-failed`, and the spec is built without them. A review that doesn't finish, or that changed your own local settings for Claude Code, which Git can't undo, stops the run, and the same command reviews again.
- **Every ending writes a report you can open in a browser:** how it ended, what was decided for you, why it stopped, each milestone with its checks, warnings, findings left and screenshots, what each session used, and the commands to go on or to look at the branch. It's one page that works offline, on a phone, in light and dark, and nothing an agent wrote can run in it. The terminal links to it.
- **With Codex too:** `$build-spec` gives the command with `--agent codex`, and each milestone is a Codex session. It runs in Codex's sandbox, with no network, nothing that may listen on a port and only this folder, not its `.git`, and the temporary one to write in, and nobody is asked for more. What a rule in `.codex/rules/project.rules` allows runs outside it, with whatever that starts, such as the hooks of a commit or the app in its browser tests, so `/build-spec` asks for one for each command that installs an approved package, starts a server or uses the network. The run doesn't start without the install rules, or while your own `~/.codex/rules` allow something, since every session would get that. A reviewer counts when Codex's own record of the subagent says it was one, and a refused command gets the rule that would allow it. Codex doesn't say what a session cost, so the report has its time and tokens. A run goes on with the agent it had, unless `--agent` says otherwise. The behaviour case `spec` passed with Codex 0.180.0, which needed `--ephemeral` gone from the behaviour runner too: with it, a Codex subagent can't start. A command that a hook refused is named also when the session's script has it in single quotes.
- **In the Claude Code and Codex plugins too:** `/callista:build-spec` and `$callista:build-spec` give the command for the plugin's own copy of the script, whose sessions get that plugin's skills and reviewer, with Claude Code's `--plugin-dir` or Codex's `-c plugins=…`. A copy runs only its own plugin's agent, and a Codex one only from Codex's folder of plugins, when it's the newest version there. The run stops when the plugin's files change during it, and a run that was cut off after that doesn't go on before you've seen it. After an update, ask `/build-spec` for the command again. Antigravity's plugin doesn't have it, since the sessions would be another agent's. The behaviour runner's `--plugin` runs the cases in an app that a plugin set up, and `spec` and `spec-ready` passed with both plugins. `spec-ready` runs in Codex too now.
- **Two behaviour tests with a real agent,** in Claude Code 2.1.354 with Sonnet: `spec` built both milestones test-first, each with a review, and `spec-blocked` stopped to ask when a milestone needed a change to the data that its spec forbids.
- **Four more for `/build-spec`,** in Claude Code 2.1.358 with Opus: `whole-spec` asks in plain words and must get the command, `spec-gap` must be asked about its gap first, `spec-draft` must be sent to `/interview`, and `spec-ready`, with nothing open, must get the command at once. A question asked with Claude Code's question tool now counts as asking, in every case.

### From a retro on Hanzi Writer, audio milestone 1

From a React + Vite SPA with IndexedDB, built from this template.

### Changed

- **Rewriting history needs a yes, also when permission prompts are off** (`AGENTS.md`, `docs/guardrails.md`, `.claude/hooks/git-guard.mjs`, `.claude/hooks/codex-rules.mjs`). An agent tidied an unpushed branch with `git rebase -i --autosquash`, then `git update-ref refs/heads/<branch>`, without asking. Nothing was lost. AGENTS.md named pushing and deploying but not rewriting history; the session skipped permission prompts, so the guard's "ask" for the rebase reached nobody; and `update-ref` without `-d` got no decision at all. The rule now names both commands and says to ask in chat when prompts are off. The guard asks before an `update-ref` in every agent, and still blocks one that deletes a ref. **New prompt to expect:** `git update-ref` for any ref, tags included, because Codex's rules can't tell a branch from the rest.
- **A failing test that never passed proves nothing** (`.claude/rules/testing.md`, "Break it on purpose"). A new e2e test was run only against a build with its guard broken. It went red and was counted as proof, but it was red on the unbroken app too: it expected one download where the app rightly makes two. It was committed, and the next full run caught it. The rule asked for a red run and not for a green one before it. It now says to see the test pass, then break the line, and that it must fail for that reason.
- **The setup a test varies is asserted too** (`.claude/rules/testing.md`, "Keep the promise in its name"). Three tests, one per prompt mode, chose the mode and then checked only that a field had some value, so all three could have run in the same mode; the reviewer caught it. The rule covered the behaviour in a test's title but not the condition. A test "as an admin" now first asserts that the user is one.
- **`/build` step 1: loosening a spec rule for some cases is a spec change.** An approved spec said a recording never plays for a reading it doesn't say. The build let one recording serve two spellings of 135 words, noted that in the Decision log, and asked only in its final report; the reviewer flagged it. "Stop when the spec is wrong or incomplete" didn't clearly cover an exception to a rule that was right. The build now makes the strict version and asks.
- **`AGENTS.md` and `testing.md` are tightened to make room** under their word caps. Every instruction is kept; some wording is shorter.

### Fixed

- **Each checkout runs its e2e tests on its own port** (`playwright.config.ts` in `docs/reference/e2e-nextjs-sqlite/` and `docs/reference/e2e-vite-indexeddb/`). Both configs had one fixed port, so while another worktree ran its tests, two runs stopped at once with the port taken. The agent had read a Gotcha about it, and `testing.md` only asks that a clash is reported, which doesn't prevent it. Without `E2E_PORT`, the port now comes from a hash of the config's folder (20000–29999). A random free port wouldn't work: Playwright loads the config again in each worker.

**To upgrade an app:** `/template-sync` brings the rules, `/build` and the guard. Fold the changed lines into AGENTS.md and `docs/guardrails.md`, run `node scripts/agent-files.mjs`, and copy the `folder`, `hash` and `PORT` lines and the `createHash` import into your `playwright.config.ts`. In a CommonJS app, use `__dirname` instead of `import.meta.dirname`.

## [4.1.0] - 2026-12-24

### Plugins for Claude Code, Codex and Antigravity

Using Callista meant copying the whole template into every app, and pulling each skill fix into each app with `/template-sync`. A plugin is installed once for all your apps, and one update brings its skills up to date in every one of them.

- **Three plugins, built from the same files as the template** (`scripts/template/plugins.mjs`, output in `plugins/`). `.claude/` stays the one place you edit. CI fails when a build is out of date, and the build stops when a skill points at a file the plugin wouldn't have.
- **`/bootstrap-project` adds each app's own files** (`scripts/template/setup.mjs`): AGENTS.md, the rules, settings and project docs. It never changes a file that's there.
- **Skills stand down in projects that aren't set up for Callista** (no `Template:` line in AGENTS.md), because an installed plugin is on in every project. git-guard isn't limited like that: in Claude Code and Antigravity it protects every project.
- **In Codex, the reviewer, git-guard and its approval rules go into the app, not the plugin.** git-guard relies on the rules it was made with. If only one of them were updated, a risky command could run without anyone being asked. Every Codex skill that changes something first checks that git-guard is on, and stops if it isn't.
- **Not done yet:** the behaviour tests don't cover the plugins, only one small app has been built with each of the Claude Code and Codex ones, and nothing updates the files setup wrote. `/template-sync` is left out of the plugins until it can. The Antigravity plugin follows its documentation and has never been installed.

**To upgrade an app:** nothing to do. The template works as before, and new apps made from it don't get `plugins/`.

### `/build` doesn't ask twice about a spec you approved

In the first plugin trials, both agents built the first milestone of an approved spec. Codex stopped to ask because it touched more than about 8 files; Claude Code changed 13 without asking. The rule didn't say which was right.

- **Approving a spec now also approves building its milestones,** however many files they touch. `/build` still stops for behaviour or a data model change that isn't in the spec, and for a significant dependency you haven't approved. Without a spec, nothing changes.

**To upgrade an app:** `/template-sync` brings the new `/build`.

### Proof that it works

Until now, "the agent writes the test first and gets a review" was something the instructions asked for. Nothing checked that agents do it.

- **Behaviour tests in real agents** (`tests/template/behaviour/run.mjs`). Six plain requests in a small app: a feature, a bug, a wording change, a vague idea, a question and "ship it". The checks use what happened (every test run is recorded with a fingerprint of the code, and there's a remote that would notice a push), not what the agent says. All six passed in Claude Code 2.1.354 with Sonnet and in Codex 0.180.0. They use paid quota, so you run them by hand before a release. Antigravity isn't covered.
- **A tested Vite starter** (`docs/reference/e2e-vite-indexeddb/`), for apps that keep their data in the browser. Until now `/bootstrap-project` had to translate the Next.js one. A weekly test applies it to the latest Vite, and also proves that it fails when it should and that the build you deploy has no test hooks in it.
- **An optional second review by the other agent** (`scripts/cross-review.mjs`): Codex reviews what Claude Code built, or the other way round. Off by default, because it sends the code to the other agent's company; tick the box in `docs/guardrails.md` or ask for it. The reviewer gets a throwaway copy of the project, so it can't change yours. In a trial, both found a planted bug that the only test missed. A failed run says "No second review" and why, so it can't pass for a review.
- **The guide shows what was tested in each agent,** with dates and versions (`docs/GUIDE.md`).

**To upgrade an app:** `/template-sync` brings the script and the `/build` step. Fold the "Second review by the other agent" section into your `docs/guardrails.md`; without it, the second review runs only when you ask for it. Apps that already have a test setup don't need the starter.

## [4.0.0] - 2026-12-24

### Codex and Antigravity support (breaking: v4)

An audit asked how well the template works outside Claude Code. In Codex it did nothing: Codex loaded none of the rules, skills or hooks, because they were all in files only Claude Code reads.

- **AGENTS.md holds the instructions now; CLAUDE.md is a one-line import of it.** Every agent reads AGENTS.md. It also lists which rules file covers which code, because only Claude Code loads `.claude/rules/` by itself.
- **Codex and Antigravity get the skills and the reviewer** (`scripts/agent-files.mjs`). `.claude/` stays the one place you edit; the script writes the copies in `.agents/` and `.codex/`, never touches a file it didn't write, and `--check` fails when a copy is out of date. In Codex, type `$build`.
- **git-guard answers each agent in its own format** (`--agent codex`, `--agent antigravity`). Codex ignores a hook that says "ask" and runs the command, so there the asking is done by approval rules (`.codex/rules/git-guard.rules`), and the hook blocks any risky command those rules can't see.
- **In Codex, approvals come to you** (`.codex/config.toml`). In a real session without this setting, another model approved `rm -rf` and nobody was asked.
- **Tried in real Codex sessions** (codex-cli 0.180.0), not only read about. **Antigravity is untested:** its files follow its documentation. The guide has a table of what each agent enforces.

**To upgrade an app** (rehearsed on a copy of Hanzi Writer, whose checks, build and browser tests then passed):

1. Run the template's copy of the script, not the app's: `node <template clone>/scripts/template-sync.mjs --app . --template <template clone> --apply`.
2. `git mv CLAUDE.md AGENTS.md`, fold in `.template-sync/AGENTS.md.upstream.diff`, and make CLAUDE.md the template's import. If AGENTS.md already exists (a framework such as Next.js may have written one), add its content to the end of yours instead, with its `BEGIN`/`END` comments.
3. In AGENTS.md, make "Rules by file" match the app's folders.
4. Run `node scripts/agent-files.mjs` and commit what it writes.
5. For Codex: list the app's own scripts in `.codex/rules/project.rules` (`/bootstrap-project` step 6 shows the format), then trust the folder and approve the hook with `/hooks`. Until then Codex runs without any of these protections.

### Plain requests start the right process

The same audit found that 13 of the 15 skills ran only when you typed their name. "Let me delete a book" got no test-first build and no review, and "continue" got a command to paste. In real sessions on an upgraded copy of Hanzi Writer, plain requests started the right skill in 0 of 4 tries before this change.

- **The agent sizes a request and starts** (`AGENTS.md`, Workflow). Small changes are edited, checked and committed. A feature goes to `/build`, a bug to `/debug`, a large or vague idea to `/interview`. It says what it picked, and naming a command still wins.
- **"Continue" starts the Next step** in `docs/progress.md`. `/handoff` and `/build` write it as "Run: `<command>`".
- **The agent may start `/build`, `/debug`, `/interview`, `/polish` and `/handoff`.** You still start `/bootstrap-project`, `/deploy`, `/retro`, `/architecture-review`, `/template-sync` and parallel mode. Codex first started `/deploy` when asked to "deploy it", by opening the skill's file; the rule now says to reply with the command and stop. Approvals for plans, merging, pushing and deploying haven't changed.
- **The same commands need your approval in every agent** (`.claude/hooks/git-guard.mjs`, `.claude/hooks/codex-rules.mjs`). Comparing them showed gaps: Antigravity's guard didn't ask before a merge, Codex blocked `npx vercel --prod` with no way to approve it, and no agent's guard asked before a deploy to anything but Vercel. All three now ask before a merge and before production deploys to Netlify, Fly, Cloudflare, Firebase and Railway, or through a `deploy` script. A test compares the three.
- **Skills only you may start say so in their first line,** for an agent that opens the file by itself.
- **A shorter guide, and a one-page start for each agent** (`docs/GUIDE.md`, `docs/start/`).

**To upgrade an app:** fold the new Workflow section into AGENTS.md, and add the `Skill(…)` lines from the template's `.claude/settings.json` to the app's `allow` list, so Claude Code doesn't ask before starting a skill. A Next step already saved in `docs/progress.md` works as it is.

### From retros and an audit of the template

From retros on an app built from this template (a React + Vite SPA with IndexedDB), after its third, fifth and seventh milestones.

### Added

- **Generated or imported data is code** (`.claude/rules/testing.md`). A build script turned open data sources into word lists and shipped 7 entries with an empty required field and one with a wrong value. The builder read only the script's summary counts; the reviewer caught it as a blocker. The testing rules spoke of behaviour, so nobody applied them to data. They now ask for invariants tested on the committed output and a sample checked against a trusted source.
- **A data fix applies to every output of the same source** (`.claude/rules/testing.md`, same rule). A review fixed entries whose prompt gave the answer away, in one generated file only. A second build read the same source through a different file, kept the leak in over 100 entries, and reached main. Nothing said a fix belongs to the source rather than to the file it was found in. The rule now puts a fix or check where every output passes through, tests the invariants on each output, and lists "nothing that gives the answer away" as an example.
- **Keep a real file from the old version before a saved format changes** (`.claude/rules/testing.md`, same rule). Backup tests built their input with the current code, so after a format change none of them would have proved that an old backup still imports. It was noticed just before the change. "Build state with the app's own code" is right for test records but hides this case, so the rule now asks for a real file from the old version, committed as a fixture and never regenerated.
- **`/build` step 4: an inventory of the guards the diff adds.** Two builds running, the reviewer found a guard whose test passed without it (an undo guard, then an "already exists" check whose double-tap test still saw the right counts). `testing.md` already said to break every guard, but nothing made the builder go through the diff and do it. Step 4 now lists each guard with the test that went red, and the list goes in the reviewer brief (step 6, and `.claude/agents/reviewer.md`).
- **Focus after a screen change** (`.claude/rules/frontend.md`). After a save, a delete or opening a new screen, focus stayed on `<body>`; the reviewer flagged each one. The rule covered only things that open, such as dialogs and menus. A screen change now moves focus to the new screen's heading, or back to the control that started it, with the same kind of test.
- **Actions on a stale derived result** (`.claude/rules/frontend.md`). Save still worked after the input was edited following a lookup, and stored results for text that had been removed; review caught it. No rule covered a result that outlives its input. Such an action now refuses or derives again, with a test that edits after the result appears.
- **Late results in the UI are dropped** (`.claude/rules/frontend.md`). A slow result overwrote a newer one three times: a load after an undo (it reached main), a file read after a newer file was chosen, and a setting saved after a newer choice. `backend.md` already had the right rule for timers and late replies, but it loads only for backend paths, so UI work never saw it. The frontend rules now have their own, with a test that lets the older result finish last.
- **The reference Playwright config has a `globalTimeout`** (`docs/reference/e2e-nextjs-sqlite/playwright.config.ts`). One e2e run took 1.7 hours on a loaded machine (the same suite takes about a minute) and nothing stopped it: the config limited server startup, not the run. It now stops after 15 minutes, `E2E_GLOBAL_TIMEOUT=<ms>` overrides that, and the comment says to check the machine's load first.

### Changed

- **`/build` step 1: an Assumption that is due is checked, or you are asked.** An Assumption marked "check before milestone 7" had its deadline moved to "before `/deploy`" by the milestone 7 build, and nobody was asked. `/build` recorded Assumptions and `/handoff` named the ones the next step crosses, but nothing made a build act on them. It now checks a due Assumption or asks you to check or postpone it, and never moves the deadline itself.
- **Prettier leaves the spec's Decision log alone** (`docs/specs/TEMPLATE.md`). Changing one cell made the formatter pad every row, so a one-line decision showed up as a 124-line diff. The formatter was doing its job and nothing exempted a table of long prose. `<!-- prettier-ignore -->` now sits directly above it. Specs you already have keep the old behaviour until you add that line.
- **The README opens with a 30-second replay.** A reader had to get through several sections before seeing the workflow do anything. An animated picture now replays one app going through all five commands and `/retro`, with the terminal on the left and the app taking shape on the right (`demo` in `scripts/template/readme-art.mjs`). Its terminal lines are copied from the sessions that built Hanzi Writer; with reduced motion it shows the last scene as a still.
- **The template is called Callista, and has a new README.** The old one opened with a diagram of all 15 commands and left out what you need to install. The new one explains the five commands and how `/retro` improves them, follows one real mistake from an app into a rule, and has setup steps for each agent. `scripts/template/readme-art.mjs` draws the pictures into `.github/assets/`, which bootstrap removes from new apps. The repository moved to `Jay-Ahuja/callista`. GitHub redirects the old address, so the `Template:` line in your apps still works.
- **`testing.md` is tightened to make room** for the data rule under its 720-word cap. Every instruction is kept; a few explanations and examples are shorter.

### Fixed

From an audit of the template itself.

- **`/template-sync` works for apps whose version was never tagged** (`scripts/template-sync.mjs`). Two apps record `v3.4.3`: "Use this template" copies `main`, whose `VERSION` said 3.4.3 for a week, but no such tag was ever made, so the sync stopped with "tag v3.4.3 not found". The script now looks for template commits with that `VERSION` and uses the one whose files agree with the app's the most (28 of 29 for both apps). A version the template never had still stops, and names the closest release. **To upgrade an app that is stuck,** run the template's copy of the script once, because the app's own copy still has the bug: `node <template clone>/scripts/template-sync.mjs --app . --template <template clone>`. The skill now always runs the clone's script.
- **`/template-sync --apply` no longer crashes when every change is safe** (`scripts/template-sync.mjs`). It wrote its report into a folder that only a conflict or a merged file created. A new test for the fix above found it.
- **git-guard reads a command the way a shell does** (`.claude/hooks/git-guard.mjs`). It split on `;`, `&&`, `|` and newlines after dropping quotes, so 22 of 23 risky git commands in the audit got past it: `(git push --force)`, `$(…)`, `bash -lc "…"`, `xargs`, `timeout`, `git -c core.hooksPath=/dev/null commit`. It also blocked harmless ones, such as a commit message that mentions `--no-verify`, or deleting a temp clone, which `/bootstrap-project` and `/retro` ask for. The docs said it caught force-pushes "in any spelling"; they now say what it can't see. **New prompts to expect:** `git restore <file>`, `git checkout -- <file>`, `git stash drop`, `rm -r`, `find -delete`, `npm publish`, `gh pr merge`, `vercel --prod`.
- **The pre-commit hook checks what you commit** (`docs/reference/pre-commit/pre-commit`). It ran Prettier on the working copy, so a badly formatted staged file passed if you had since fixed it without staging, and a good one was blocked by a later edit. It also skipped names with non-ASCII characters and failed on symlinks. **To upgrade an app,** copy the new file over `.githooks/pre-commit`, unless you changed yours.
- **New apps no longer carry the template's `VERSION`** (`template.json`, `/bootstrap-project`). It wasn't listed as template-only, so every app kept a file that looked like its own version. **To upgrade an app,** delete `VERSION` if the app doesn't use it; the `Template:` line in CLAUDE.md is the record.
- **`/template-sync` clones into a `mktemp -d` folder** instead of one under `$TMPDIR`, which often isn't set on Linux; the clone then went to the root of the disk.
- **The README's example app link works.** It pointed at a private repository, a 404 for everyone else. It now points at Hanzi Writer, which is public.

## [3.6.0] - 2026-12-13

From milestone retros on two apps built from this template (one of them an Electron desktop app), and the release mix-ups around 3.4.2 and 3.5.0.

### Added

- **`npm run screens` (reference `scripts/screens.mjs`), and `/build` step 4 uses it, replacing 3.5.0's committed screenshot spec.** To save screenshots for the reviewer, `/build` wrote a throwaway spec into `e2e/`, ran it and deleted it; to look at a page with other data it hand-started the server on another port with a temp database, and had to put a script in the project root before it could import Playwright. It happened in two milestones running. `npm run screens -- <path> <name> [--seed]` builds if the source changed, starts the app on a free port against a temp database (seeded with `--seed`), saves full-page screenshots at the app's viewports to `test-results/screenshots/<name>-<width>.png`, then stops the server and deletes the database. Bootstrap installs it with the rest of the reference harness, and the weekly harness smoke test runs it.
- **When the right result looks like nothing happened, change the starting state first** (`.claude/rules/testing.md`). A browser test for "Retry on an item that still fails keeps it failed" passed whether or not Retry did anything: the error shown was the same before and after. The red step couldn't expose it (the button didn't exist yet); the reviewer did. The rule now says to make the starting state differ from the expected end state (a different error, a marker value) whenever the expected result is "unchanged", "still failed" or "skipped".
- **Test reused code with the state only the new caller brings** (`.claude/rules/testing.md`, under "Failure paths are part of the slice"). Extracting a shared step for a second caller turned "update only if it changed" into "always update". Harmless for the first caller, which never had an existing value; on the second it could overwrite a good one. Tests covered the new caller's happy path only, and the reviewer caught it.
- **Create test records with helpers in the seed module** (`.claude/rules/testing.md`; the reference `seed.ts` now exports `addBook`). A browser test inserted a record by hand with a made-up file path. When the page started showing that file, the request 404'd, the console-error fixture failed the test, and it cost an e2e cycle; the same inline `INSERT` had been copied into two unit tests. With one helper per main entity, a new required field changes one function.
- **A fake is only as true as the output it was copied from** (`.claude/rules/testing.md`). In an Electron desktop app built from this template, the login-item tests used a fake that returned the platform API's documented shape. The real platform quoted each argument itself, so the app quoted a folder twice and the first real Windows login showed an error. The fake agreed with the docs, so no test could fail, and "read the docs that ship with the project" pointed the wrong way because the docs were wrong. A fake of a platform or library API is now built from output read once from the real thing, the test says where and when it was seen, and a shape that can't be read is recorded as an Assumption.
- **A timer must check it still belongs to the current connection** (`.claude/rules/backend.md`). The same app's per-call timeout feature took three commits and two review rounds; the second found a stale request's timer abandoning the newer connection made after a restart. The rule on flags on shared state did not cover timers and late callbacks, which are the same hazard. A timer, callback or late reply that can outlive its request or connection now checks a generation counter or identity before it acts, with a test that lets the old one fire after a new one has started.
- **A release workflow** (`.github/workflows/release.yml`). Pushing a `v*` tag now fails unless `VERSION` in the tagged commit matches the tag and the CHANGELOG has a non-empty section for it, then publishes the release with that section as its notes. Run it by hand with a tag to rewrite an existing release's notes from `main`. Two releases in a row went out wrong by hand: `v3.4.2` tagged a commit whose `VERSION` said 3.5.0 (so `/template-sync --to v3.5.0` failed with "tag not found"), and `v3.5.0` (below) tagged one that said 3.4.3, with no release notes. MAINTAINING.md also checks the tag before you push it.

- **`/retro` opens the template pull request itself** (`scripts/template-pr.mjs`, `/retro` step 5). Template fixes used to stop at `docs/retro-for-template.md`, and getting them into the template meant opening another session and carrying the notes over by hand. Now, if your GitHub account can push to the template, `/retro` clones it fresh into a temp folder on a `retro/<app>-<date>` branch, and a separate agent applies the fixes there, following CONTRIBUTING and running CI's checks. You see the diff before anything is pushed, and the PR link is written back to the notes file so nothing is sent twice. Someone else's template, no `gh` login, or a non-GitHub template: it says why and keeps the notes file, as before.

### Changed

- **The testing rules are merged, and rule files are capped.** Every retro added a rule and none merged one: `testing.md` went from 373 words in 3.4.1 to 976 with this release's additions, and CLAUDE.md gained three bullets about edits. Rules that said one thing from different sides are now one rule each: "prove every check can fail" (break it on purpose, the name's promise, the nothing-happened case, the library control), "a fake proves only what it can do", and in CLAUDE.md "check every edit by what changed". Every instruction is kept; `testing.md` is 686 words. `scripts/template/check.mjs` now caps CLAUDE.md and each rules file, and `/retro` sharpens an existing rule before adding one.
- **Unit tests must not read real user state either** (`.claude/rules/testing.md`, reference `vitest.config.mts`). The 3.4.3 rule covered e2e only. In the Electron app, unit tests that never injected an optional dependency fell back to the real one and read the developer's own per-user config folder: they passed on a machine with the third-party app installed and failed 63 tests in CI, which has none. The rule now covers unit and e2e tests, and the reference vitest config points `APPDATA`, `LOCALAPPDATA`, `HOME`, `USERPROFILE` and `XDG_CONFIG_HOME` at a folder that does not exist, so a forgotten injection fails on every machine, not only in CI.
- **The Next step names the exact command to type** (`/handoff`, `/build` step 5, and a new first Workflow bullet in CLAUDE.md). After `/clear` the user typed "continue"; `docs/progress.md` said to run `/build …`, but `/build` is user-only (`disable-model-invocation`), so Claude couldn't start it and the user had to work out the command themselves. The Next step is now written as "Type: `<exact command>`" on its own line, and CLAUDE.md tells Claude to answer "continue" with that command.

## [3.5.0] - 2026-12-11

Tagged on the merge of #5, but that commit's `VERSION` still said 3.4.3 and these entries were still under `[Unreleased]`; this heading and `VERSION` were set afterwards. The tag stays where it is, since apps may already have synced to it. There is no `v3.4.3` tag: its changes reached apps through `v3.5.0`.

From a retro on an app built from this template (a React + Vite SPA with IndexedDB), after its first milestone.

### Added

- **When the behaviour is a library's, use a control** (`.claude/rules/testing.md`). A "wrong stroke isn't kept" e2e check went through two versions, both built on a guess about how a drawing library renders strokes, and the second passed for a correct stroke too. "Break the key line" can't help when the behaviour lives in a library: there is no line of yours to break. The rule now says to put the contrasting case in the same test and assert on what the user sees, not on the library's DOM.
- **Error states need a way forward** (`.claude/rules/frontend.md`). A failed save showed a message but offered no way to save the user's work again; the reviewer flagged it as a should-fix. An error state now offers retry, skip or go back, keeps what the user already did, and a retry needs a test where the second try succeeds.
- **Test hooks on `window` must be awaited** (`/bootstrap-project`, testing setup). The app's e2e fixture called `window.__e2e` right after `page.goto("/")`, but the app installs those hooks after a dynamic `import()`, which can finish after `load`: tests failed intermittently in about 250 ms with "window.__e2e missing" (seen with `--repeat-each=4`). The reference harness is Next.js only, so bootstrap's guidance for client-side-database apps now says to `page.waitForFunction` for the hooks before every call, also after a reload, and to turn a timeout into an "is this an e2e build?" error.
- **A React Gotcha: e2e never runs StrictMode** (`/bootstrap-project`, framework docs). The e2e build is a production build, so effect cleanup around an imperative library is never double-mounted in tests. Bootstrap now adds a Gotcha telling the builder to check such code once on the dev server.

### Changed

- **Restore a deliberate break safely** (`.claude/rules/testing.md`). A guard was broken on purpose to prove its test could fail, and `git checkout --` silently did nothing because the file was untracked. The rule now says to break with a marker (`BROKEN`), restore by reversing that edit, and check the marker count is 0.
- **`/build` step 4: screenshots come from a committed spec.** Screenshots taken with a throwaway spec couldn't be regenerated by the reviewer. They now come from a committed `e2e/screenshots.spec.ts` that also asserts the layout fits each viewport.
- **`/build` step 5: departures from the spec go in the spec.** A data-shape change (nested state instead of the spec's flat fields) was recorded only under architecture.md's Decisions until the reviewer asked. Anything built differently from the spec (data shape, flow, copy) now goes in the spec's Decision log and its text too.

## [3.4.3] - 2026-12-05

From a second retro on the same app, after a milestone and its first real end-to-end run against the live third-party services.

### Added

- **Two rules for edits that remove or half-apply.** The v3.4.2 rule covered a replacement that matches nothing. It did not cover a slice-replace from an index to end-of-file, which silently deleted five freshly written tests (caught only because the test count fell), nor a multi-file script that aborted midway: the files it had already written stayed written, so re-running it applied those edits twice and five duplicated lines reached a commit.
- **A rule for flags on shared state.** Four flags were added to one long-lived object across three milestones, and every one produced a reviewer finding of the same shape: a timestamp never cleared, a long-running operation with no in-flight guard, a second concurrent caller sending a duplicate request. Two were blockers — one orphaned a resource on a third-party service, the other destroyed a record of live state. Each now has to say who sets it, who clears it, and what a concurrent caller does.
- **A rule that a guard needs a test that fails without it.** A reviewer deleted an `|| this.attempting` clause and all 182 tests stayed green: the guard was dead code. The existing rule covered assertions that cannot fail; nothing covered the code.
- **A rule that e2e must neither read real user state nor be disturbed by it.** One milestone produced both halves: a code path that would have read the developer's own application config during tests, and a test asserting a global hotkey registration that failed whenever the real app was running — with a bare "expected true, received false" and no hint why.

### Changed

- **`/build` step 1: an acceptance criterion resting on unobserved third-party behaviour is an assumption, not a fact.** An AC stated the app must make no "end broadcast" API call, resting on a provider flag ending the broadcast when ingestion stopped. Three milestones, and a test that scanned the source and failed if the call was ever added, were built on it. The first real run disproved it, and the user's broadcast stayed live. Such an AC now has to be mirrored into architecture.md's Assumptions and marked unverified until a real run.

### Fixed

- **`VERSION` said 3.5.0 while the release was tagged `v3.4.2`.** The previous release's PR chose the number from the semver rules in this file's preamble rather than from the tag, so `main` claimed a version that no tag matched, and `template-sync` (which resolves `--to` from the newest `v*` tag) reported "3.4.1 → 3.4.2" against files calling themselves 3.5.0. `VERSION` and the heading now follow the tag. **The version number is the maintainer's to choose**; see MAINTAINING.md.

## [3.4.2] - 2026-12-05

From a retro on an app built from this template, after two milestones: every finding was something any next app would hit.

### Added

- **Failure paths are part of the slice** (`.claude/rules/testing.md`). `/build` says to start with the happy path, but nothing made the failure branches a condition of finishing. A method shipped with every `catch` untested and held three bugs, two of which showed the user a wrong state; a reviewer found them because no test could. The rule now says a method with a `catch`, a guard clause or an error return isn't finished until each branch has a test, written before the slice is committed.
- **A negative assertion against a fake proves only what the fake can do** (`.claude/rules/testing.md`). The same finding came back in two consecutive builds: `not.toContain("secret")` where no secret was ever passed in, and `not.toContain("transition")` against a fake with no transition method. "Prove it can fail by breaking the key line" can't catch these — there is no line to break. The rule now says to assert "we never do X" against something that could really do X: the real interface, or the source itself.
- **Assert that every programmatic edit applied** (Engineering rules in CLAUDE.md). Twice, a string replacement matched nothing and vanished without an error, because the formatter had rewrapped the text being matched; one of them surfaced only as a typecheck failure much later.

### Fixed

- **`/build` pointed the reviewer at a directory Playwright deletes.** The screenshot step said to save to `test-results/`, which is Playwright's default `outputDir` — emptied at the start of every run. A reviewer opened it and found nothing, and a handoff citing those paths pointed at nothing. The step now names `test-results/screenshots/`, and the reference Playwright config sets `outputDir: "test-results/pw-output"` so the run clears only its own output. `/polish`'s `test-results/polish/` screenshots survive a run for the same reason.
- **Test counts in docs came from memory.** `docs/progress.md` recorded the wrong e2e count in two milestones running (13 for 15, then 27 for 29), caught both times by a reviewer. `/build`'s doc step now says to take any count from the runner (`npm run e2e -- --list`), not from a remembered run.

### Changed

- **`/build` asked for screenshots "at 375px and desktop",** which assumes a web app; on a fixed-size desktop app it contradicted the app's own generated `frontend.md` ("no responsive or mobile work needed"). It now says "at the app's real viewport(s)". `/polish` still names 375px and desktop, where the breakpoints are the point.

## [3.4.1] - 2026-12-05

### Fixed

- **`/interview` on a brand-new app pointed you at `/build`,** which would start building with nothing set up. It now suggests `/bootstrap-project` when the app isn't set up yet; bootstrap picks up the approved spec and skips its own interview.

### Changed

- The lifecycle diagram shows the path for an important app: `/interview` first, then `/bootstrap-project`. The guide and README say the same.

## [3.4.0] - 2026-12-05

Published as a public template repository, under the name `jay-ahuja-framework`.

### Added

- **`/template-sync`** and `scripts/template-sync.mjs`: pull later template improvements into an app built from an earlier version. The script compares three copies of each file: the version the app started from, the latest version, and the app's own copy. Files you never changed update automatically. Files you changed get a merge draft, and the files that are partly yours (CLAUDE.md, settings.json, rules, guardrails) get the upstream diff to fold in. Tested with throwaway git repos, and on Shelf (v3.0.0 → v3.4.0).
- **`template.json`**: lists which files belong to the template only, which ones are synced, and which ones are merged.
- **Template CI:** consistency checks (frontmatter, slash commands, file references and links, manifest, version), 48 tests (the git-guard hook and template-sync), shellcheck and Prettier.
- **A weekly harness smoke test:** a fresh `create-next-app@latest`, plus `docs/reference/` applied as its README says, plus every check, the build, e2e twice, live mode and the pre-commit hook. A framework change that breaks the template shows up as a red run, not as a broken new app.
- `VERSION`, `LICENSE` (MIT), `CONTRIBUTING.md`, `MAINTAINING.md`, `SECURITY.md`, issue and PR templates, and a README that works as a landing page.

### Changed

- Bootstrap records `Template: <repo URL> v<VERSION>` in CLAUDE.md, and removes the template-only files from new apps.

### Fixed

- **`/build` was never committed.** The `.gitignore` line `build/` (meant for build output) also matched `.claude/skills/build/`. Every git copy of the template, and every app made from one, silently lacked the main command; only folder copies such as zips had it. Now anchored to `/build/` and `/dist/`, and the template check fails on any shipped file that git would ignore. Found by running the checker on a fresh clone.
- Five skills had an `argument-hint` starting with `[`, which YAML reads as a list instead of text: `/retro`, `/polish`, `/deploy`, `/architecture-review`, `/review-integrate`. Found by the new frontmatter check.

## [3.3.0] - 2026-12-05

Ideas from Matt Pocock's skills, each checked on a real project.

- **`grilling`** (background skill) now holds the interview technique. `/interview` and `/bootstrap-project` both use it, instead of one skill reading another's file. It also covers **throwaway prototypes** for visual decisions and **glossary** terms (`docs/GLOSSARY.md`).
- **Tracer-bullet milestones:** milestone 1 is the thinnest end-to-end path, and every milestone leaves the app working.
- **Test-first `/build`** (red → green → refactor, one vertical slice at a time). _Found while checking it:_
  - `next build` type-checked red unit tests and stopped the e2e server. Fixed with `tsconfig.build.json`.
  - The reviewer found a test that never exercised half its title. New rule: a test's name is a promise.
  - The new date code used `toISOString` (the UTC day). Unit tests now run in a non-UTC time zone, and the bug was proven to fail there.
- **`/retro`:** fixes the environment, not just the code, and marks fixes as project or template. _Its dry run caught a latent hazard:_ live tests could have run delete tests against production. Live mode now runs only `@live` tests and disables the database fixture.
- **`/architecture-review`:** the 3–5 changes most worth making. Its dry run on Streaks found the two deploy-blocking seams (time zone, sync DB). The skill was clarified from that run's feedback.
- **`/deploy`** plus a reference **deploy wizard** (`docs/reference/deploy-wizard.sh`): shellcheck-clean, works on macOS's bash 3.2, has a `--dry-run`, never gives preview deploys the production database, and secrets go straight into the host's prompt.
- **git-guard hook:** reads the whole command, so `git -C . push`, `bash -c "git push -f"`, `rm -fr` and `--no-verify` can't slip past prefix rules. Tested on 44 commands.
- **Prettier and a pre-commit check** (formatting, lint, types; about 4 seconds), with no Husky. CI runs the same `npm run check` as locally. Template files are pre-formatted.
- **Two-angle review** in `/review-integrate`: spec conformance and standards, in parallel.
- Bootstrap records the template version in CLAUDE.md, and `/retro` checks the CHANGELOG before proposing a fix that already exists.
- `docs/GUIDE.md` includes the lifecycle diagram (`docs/images/lifecycle.png`) showing all 14 commands.
- The reviewer now also checks accessibility (errors on the right field; focus, Escape and focus return), which reviews kept finding.

## [3.2.0] - 2026-12-05 (untagged)

- **New `/interview` skill: plan before building.** It questions you relentlessly, round by round, with a recommended answer for each question, until every decision is made, then writes `docs/specs/NN-<slug>.md`. The spec covers scope, flows, data, edge cases, UI states, testable acceptance criteria, a milestone plan and a decision log. It writes no code, and it hands off to a fresh session to build. Inspired by Matt Pocock's `grill-me` and Thariq Shihipar's spec-interview workflow.
- `docs/specs/TEMPLATE.md`: the spec format.
- Bootstrap runs `/interview` in `quick` mode, or reuses an approved spec.
- `/build` accepts `docs/specs/<file>.md milestone <n>` and won't re-ask what a spec decided. For big or open-ended work with no spec, it recommends `/interview` first.
- `/parallel-plan` uses the spec's parallel-safe milestones. The reviewer treats spec decisions and acceptance criteria as the bar.
- CLAUDE.md, README and GUIDE updated.

## [3.1.0] - 2026-12-05 (untagged)

- Added `docs/GUIDE.md`: a step-by-step guide for the human, from one-time setup through `/bootstrap-project`, the `/build` loop, `/debug`, `/polish`, `/handoff`, parallel mode and deployment.

## [3.0.0] - 2026-12-05

Fixes from the Streaks run.

Each change below fixes a problem found while building Streaks with v2. A fresh project ("Shelf") was then bootstrapped from v3 to check the fixes.

### Browser testing is built in

| Problem in the Streaks run                                                                                                                                     | Change                                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No test harness, so I improvised scripts outside the repo: 6 false failures (stale servers, a DB deleted under a running server, wrong locators, fake timings) | Bootstrap sets up Playwright with `webServer`, a fresh temp DB per run and `reuseExistingServer: false`. A **verified reference harness** is in `docs/reference/e2e-nextjs-sqlite/` |
| No seed data; one seed attempt failed because the tables didn't exist yet                                                                                      | `npm run db:seed` uses the app's own migrations; the e2e `db` fixture seeds through the same code                                                                                   |
| Browser tests weren't in CI and couldn't be reused                                                                                                             | `e2e/` lives in the repo, and CI runs it                                                                                                                                            |
| The reviewer couldn't check the UI                                                                                                                             | The reviewer may run `npm run e2e`; `/build` passes it screenshots                                                                                                                  |
| A test that could never fail                                                                                                                                   | Testing rule plus `/build` and `/debug`: **prove the key test fails** without the change                                                                                            |
| Hidden routes and route announcers matched locators twice                                                                                                      | Testing rule: role-based, visible-only locators; filter alerts by text                                                                                                              |
| _(found while checking v3)_ Tests passed only because of run order                                                                                             | Fixtures that reset state are **automatic**; e2e runs with `--repeat-each=2`                                                                                                        |

### Framework surprises are written down

| Problem                                                                                         | Change                                                                                                                                  |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Next 16 traps (`connection()`, `proxy`, hidden routes, generated types) were only found by luck | CLAUDE.md rule: read the docs bundled with the project before using an unfamiliar major version. Bootstrap records traps in **Gotchas** |
| The same surprises came up again in later sessions                                              | `architecture.md` has a **Gotchas** section, read before UI or framework work; `/debug` and `/polish` add to it                         |
| Typecheck failed on a fresh clone                                                               | Bootstrap step 7: **fresh-clone check** of every command, with zero warnings                                                            |
| A dependency conflict from an unpinned runtime                                                  | Bootstrap pins the runtime (`.nvmrc`, `engines`, CI) and fixes conflicts by version, never with `--force`                               |

### Review loop

| Problem                                                  | Change                                                                                                        |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Every review flagged "docs not updated"                  | `/build` updates docs **before** review; the reviewer ignores doc staleness                                   |
| A custom reviewer prompt every time                      | A standard brief: base commit, goal, actual check and e2e results, screenshots, focus areas                   |
| Assumptions that only break later (server-clock "today") | **Assumptions** section; the reviewer suggests entries; `/handoff` raises them when the next step crosses one |
| Rejected form input was lost (React form reset)          | Recorded as a stack Gotcha, with the fix pattern in the reference app                                         |

### Parallel mode

| Problem                                                         | Change                                                                                                    |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Agents couldn't start their reviewer and self-reviewed silently | They must write "self-reviewed only" in the Handoff; `/review-integrate` **always** reviews independently |
| A test file wasn't an owned path                                | Owning `x.ts` includes `x.test.ts` and `x.spec.ts`                                                        |
| Shared docs weren't owned by any task                           | Tasks write notes in their Handoff; `/review-integrate` moves them into the shared docs                   |
| Ports and DBs had to be set up by hand per agent                | The task template has an **Environment** section (port, DB, commands)                                     |
| A schema change risked existing data                            | Task 0 must check that a populated old database upgrades cleanly                                          |
| Reviewers couldn't check the combined result                    | `/review-integrate` runs an e2e test across task boundaries after merging                                 |

### Approvals

| Problem                                                | Change                                                                                                                          |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| "Ask before merging" was ambiguous while you were away | Merge policy in `docs/guardrails.md`, or a one-off `/review-integrate merge`                                                    |
| Approval prompts for every routine command             | Bootstrap allow-lists the check, build, e2e and seed commands; settings pre-allow `git rev-parse` and `git worktree add/remove` |

### How v3 was checked (Shelf)

- Bootstrapped from v3. Pinning the runtime first avoided the dependency conflict, and the **browser tests passed the first time**, with 0 harness failures (v2 had 6).
- The fallback path worked: the Chromium download was blocked, so it used `PW_CHANNEL=chrome` and recorded that in Gotchas.
- **Mutation checks:**
  - Removing `connection()` turns the smoke test red ("0 books", frozen at build).
  - Removing the input echo turns the rejected-input test red.
- **Fresh clone:**
  - `npm ci`, check, build, e2e and seeding a new DB all passed.
  - No server was left running and no temp databases were left behind.
- **A real `/build` with the new review brief:** the reviewer ran e2e with `--repeat-each=2` and found an order-dependent test in the harness itself. That fix is now in the reference harness and the testing rule. It passed 12 of 12.
- **Found while checking:** reference files left in a bootstrapped project broke typecheck (6 errors). Bootstrap now deletes `docs/reference/` after copying.

## [2.0.0] - 2026-12-05

### Changed

- Rebuilt for a solo developer. `/build` is the default single-agent loop (plan, implement, check, review, commit). Parallel mode (`/parallel-plan`, `/implement-task`, `/review-integrate`) is opt-in.
- Real permissions in `settings.json`, commands in CLAUDE.md, a read-only reviewer that can see diffs, skills with numbered steps and stopping points, and `/debug` and `/polish`.

## [1.0.0] - 2026-12-05 (the version this repo started from)

### Added

- First version: CLAUDE.md, architect, developer and reviewer agents, plan, implement, review and handoff skills, docs as memory, and task files with owned paths.

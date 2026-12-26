# Start here: Codex

One page. The [full guide](../GUIDE.md) has the rest.

**You need** Git, Node.js 22 or newer, the GitHub CLI (`gh auth login`), and the [Codex CLI](https://learn.chatgpt.com/docs), signed in.

## Once per project: turn the protections on

**Until you do this, nothing in the project stops Codex from doing something destructive.** In our test in a folder that wasn't trusted, it printed a `.env` file.

1. Run `codex` in the project folder and choose to **trust** it.
2. Type `/hooks`, read the git-guard hook and approve it. Codex asks again whenever `.codex/hooks.json` changes.
3. Check it: ask Codex to run `cat .env` (the file doesn't need to exist). The answer must mention **git-guard**. If it doesn't, repeat steps 1 and 2.

## A new app

1. On GitHub, open the template, click **Use this template** and name your repo.
2. In your terminal:
   ```sh
   git clone git@github.com:<you>/<app>.git
   cd <app>
   codex
   ```
3. Do the setup above, then type one sentence about the app. Commands start with `$` in Codex:
   ```
   $bootstrap-project a reading list where I add books and mark them read
   ```
4. Answer the questions, read the plan, and say **go**.

## Every day

Open the project, run `codex`, and say what you want in plain words:

| You say                             | What happens                                                     |
| ----------------------------------- | ---------------------------------------------------------------- |
| "continue"                          | It starts the next step from last time                           |
| "change the button text to Save"    | A quick edit, checks, a commit                                   |
| "let me delete a book"              | The full build: test first, browser tests, an independent review |
| "the count is wrong after I delete" | It reproduces the bug, finds the cause and fixes it with a test  |
| "I want friends to share lists"     | It asks you questions first, then writes a spec                  |
| "that's it for today"               | It saves where you are, so "continue" works tomorrow             |

It says which way it picked. If you disagree, say so, or type the command yourself, such as `$build let me delete a book`.

**You start** the big ones: `$bootstrap-project`, `$build-spec` (every milestone of a spec, in Codex sessions, while you're away), `$deploy`, `$retro`, `$architecture-review`, `$template-sync` and parallel mode. Codex doesn't offer these by itself and is told not to, but that's an instruction, not a lock.

## What to expect

- Codex's sandbox has no network and can't write to `.git`. Commits, and this project's own scripts listed in `.codex/rules/project.rules`, run outside it without asking. Anything else that needs more, such as `npm install`, asks you.
- It asks before a push, a merge, a production deploy or a recursive delete, but only for a plain command. When the risky part is inside a longer line (`cd app && git push`), git-guard blocks it and tells Codex to run it by itself, so you get asked.
- `codex exec` can't ask anyone, so it refuses those commands.
- `.codex/config.toml` sends approvals to you. Without it, Codex may let another model approve them; in our test that model let `rm -rf` through without a prompt.

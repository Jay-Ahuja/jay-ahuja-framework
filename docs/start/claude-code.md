# Start here: Claude Code

One page. The [full guide](../GUIDE.md) has the rest.

**You need** Git, Node.js 22 or newer, the GitHub CLI (`gh auth login`), and [Claude Code](https://docs.claude.com), signed in.

## A new app

1. On GitHub, open the template, click **Use this template** and name your repo.
2. In your terminal:
   ```sh
   git clone git@github.com:<you>/<app>.git
   cd <app>
   claude
   ```
3. Type one sentence about the app:
   ```
   /bootstrap-project a reading list where I add books and mark them read
   ```
4. Answer the questions, read the plan, and say **go**. Setup takes about 20–30 minutes and ends with every check passing on a fresh copy.

## Every day

Open the project, run `claude`, and say what you want in plain words:

| You say                             | What happens                                                     |
| ----------------------------------- | ---------------------------------------------------------------- |
| "continue"                          | It starts the next step from last time                           |
| "change the button text to Save"    | A quick edit, checks, a commit                                   |
| "let me delete a book"              | The full build: test first, browser tests, an independent review |
| "the count is wrong after I delete" | It reproduces the bug, finds the cause and fixes it with a test  |
| "I want friends to share lists"     | It asks you questions first, then writes a spec                  |
| "that's it for today"               | It saves where you are, so "continue" works tomorrow             |

It says which way it picked. If you disagree, say so, or type the command yourself, such as `/build let me delete a book`.

**You start** the big ones: `/bootstrap-project`, `/build-spec`, `/deploy`, `/retro`, `/architecture-review`, `/template-sync` and parallel mode. Claude isn't offered these and is told not to start them.

**It always asks before** pushing, merging or deploying, and before deleting folders or throwing away uncommitted work. Force-pushing, skipping the commit checks and printing `.env` files are blocked.

Type `/clear` between features. The project's memory is in files, so nothing is lost.

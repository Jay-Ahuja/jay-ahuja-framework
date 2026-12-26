# Start here: Antigravity (Google)

One page. The [full guide](../GUIDE.md) has the rest.

**This one isn't tested yet.** The files follow Antigravity's documentation, but nobody has run the workflow in it. If something doesn't work, please open an issue. Google's older Gemini CLI isn't supported: it stopped working for personal accounts in June 2026, and Antigravity replaced it.

**You need** Git, Node.js 22 or newer, the GitHub CLI (`gh auth login`), and the [Antigravity CLI](https://antigravity.google/docs), signed in.

1. On GitHub, open the template, click **Use this template** and name your repo.
2. In your terminal:
   ```sh
   git clone git@github.com:<you>/<app>.git
   cd <app>
   agy
   ```
3. Check that the guard works: ask it to run `cat .env` (the file doesn't need to exist). The answer must mention **git-guard**. If it doesn't, nothing here stops a destructive command, because Antigravity carries on when a hook fails to run.
4. Type one sentence about the app:
   ```
   /bootstrap-project a reading list where I add books and mark them read
   ```

After that, say what you want in plain words, or type a command such as `/build let me delete a book`. The [Claude Code page](claude-code.md#every-day) shows what to expect.

**You start** the big ones (`/bootstrap-project`, `/build-spec`, `/deploy`, `/retro`, `/architecture-review`, `/template-sync`, parallel mode). `/build-spec` builds every milestone of a spec while you're away, in Claude Code sessions, so it needs Claude Code too. Antigravity is told not to start them itself, but nothing enforces it. It should still ask you before it pushes, merges or deploys.

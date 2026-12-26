<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.svg">
    <img alt="Callista" src=".github/assets/banner-light.svg">
  </picture>
</h1>

<p align="center">A five-command workflow for building apps with Claude Code, Codex and Antigravity.</p>

<p align="center">
  <a href="https://github.com/Jay-Ahuja/callista/actions/workflows/template-ci.yml"><img alt="Template CI" src="https://github.com/Jay-Ahuja/callista/actions/workflows/template-ci.yml/badge.svg"></a>
  <a href="https://github.com/Jay-Ahuja/callista/releases"><img alt="Release" src="https://img.shields.io/github/v/release/Jay-Ahuja/callista"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
</p>

<p align="center">
  <a href="#get-started">Get started</a> ·
  <a href="#the-five-commands">The five commands</a> ·
  <a href="docs/GUIDE.md">Guide</a> ·
  <a href="https://github.com/Jay-Ahuja/hanzi-writer">Example app</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/demo-dark.svg">
    <img alt="A 30 second replay of Callista building an app, with a terminal on the left and the app on the right: interview asks questions and writes a spec; bootstrap sets up the app with tests; build writes a failing test first, one milestone at a time, and a second agent finds a bug, which is fixed; polish fixes a name that overflows on a phone; deploy asks before the push and the app goes live; retro turns the mistake into a rule for the next app" src=".github/assets/demo-light.svg">
  </picture>
</p>

<p align="center"><sub>Replayed from the Claude Code sessions that built <a href="https://github.com/Jay-Ahuja/hanzi-writer">Hanzi Writer</a>, shortened to 30 seconds. The app on the right is a drawing of its real screens.</sub></p>

## Why Callista

Many AI coding setups keep adding skills, agents and commands, until it is hard to tell which of them improve the result.

Callista has five commands that take an app from an idea to a live URL. After a milestone, `/retro` reviews what went wrong and proposes fixes to the rules, commands and tests. You choose which to apply, and the next run starts with them in place. The workflow improves each time it is used.

## The five commands

Each command has a defined output and a condition to meet before the next one starts.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/steps-dark.svg">
    <img alt="The five commands: interview, bootstrap, build, polish and deploy, with what each produces and what must be true before moving on. Retro then proposes fixes, and the next run starts with them" src=".github/assets/steps-light.svg">
  </picture>
</p>

Once the app is set up, you can describe a change in plain words, such as "let me delete a book", and the agent chooses the command. Setup, deployment and `/retro` are left for you to start.

## How the workflow improves

This example comes from [Hanzi Writer](https://github.com/Jay-Ahuja/hanzi-writer), an app for practising Chinese characters that was built with Callista.

1. **Build.** One milestone [added custom decks](https://github.com/Jay-Ahuja/hanzi-writer/commit/b7a6c57): paste a list of words, look them up, then save.
2. **Review.** The second agent found that Save still worked after the list was edited, so it stored words that had been removed from the list. The [fix](https://github.com/Jay-Ahuja/hanzi-writer/commit/9cf5ac9) included a browser test.
3. **Retro.** `/retro` turned the mistake into a general rule and [sent it to the template](https://github.com/Jay-Ahuja/callista/pull/10).
4. **Next run.** New apps start with the rule. Existing apps receive it through `/template-sync`, which keeps their own changes.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/learn-dark.svg">
    <img alt="A mistake in one app becomes a rule in the template through retro, then reaches your other apps through template-sync" src=".github/assets/learn-light.svg">
  </picture>
</p>

## Get started

You need Git, Node.js 22 or newer, the [GitHub CLI](https://cli.github.com), and one of the three agents. Then pick one:

- **[Install the plugin](#install-the-plugin)** (new): install it once and use it for every app, with no template to copy.
- **[Use the template](#use-the-template)**: each app gets its own copy of the workflow, which you can edit and update with `/template-sync`.

> [!IMPORTANT]
> **Codex needs some setup first.** Trust the project folder, then type `/hooks` and approve the git-guard hook. The protections are off until you do both. The [Codex page](docs/start/codex.md) shows how to check them.

### Install the plugin

1. Install it once per computer.

   **Claude Code**

   ```sh
   claude plugin marketplace add Jay-Ahuja/callista
   claude plugin install callista@callista
   ```

   **Codex**

   ```sh
   codex plugin marketplace add Jay-Ahuja/callista
   codex plugin add callista@callista
   ```

   **Antigravity** (not tested)

   ```sh
   git clone https://github.com/Jay-Ahuja/callista
   agy plugin install ./callista/plugins/antigravity
   ```

2. Open your agent in a new, empty folder and describe the app in one sentence:

   | Agent       | Type this                                    |
   | ----------- | -------------------------------------------- |
   | Claude Code | `/callista:bootstrap-project a reading list` |
   | Codex       | `$callista:bootstrap-project a reading list` |
   | Antigravity | `/bootstrap-project a reading list`          |

   Codex adds its files, then stops until you trust the folder and approve git-guard. Then type the same command again.

3. Answer a few questions and approve the plan. The result is a running app with tests, sample data and CI.
4. Type `continue` in a new session to build the first milestone.

The other commands start with `callista:` too, such as `/callista:build`. Antigravity uses the short names, and its plugin has no `/build-spec`.

Before you install it:

- **Updating the plugin doesn't update the files it added to your apps,** such as AGENTS.md and the rules. `/template-sync` isn't in the plugin yet.
- **In Claude Code and Antigravity, [git-guard](#safety) runs in all your projects** while the plugin is on. In Codex, it's added to each app.
- **Don't use it in an app made from the template,** which has its own copy of the skills.

To update it, see the page for [Claude Code](plugins/claude/README.md#update), [Codex](plugins/codex/README.md#update) or [Antigravity](plugins/antigravity/README.md#update).

### Use the template

1. Click **Use this template** at the top of this page, name your repository and clone it.
2. Open the folder in your agent:

   | Agent                                    | Start it with |
   | ---------------------------------------- | ------------- |
   | [Claude Code](docs/start/claude-code.md) | `claude`      |
   | [Codex](docs/start/codex.md)             | `codex`       |
   | [Antigravity](docs/start/antigravity.md) | `agy`         |

3. Describe the app in one sentence. In Codex, commands start with `$` instead of `/`.

   ```
   /bootstrap-project a reading list where I add books and mark them read
   ```

4. Answer a few questions and approve the plan. The result is a running app with tests, sample data and CI.
5. Build the first milestone:

   ```
   /build docs/specs/01-my-app-v1.md milestone 1
   ```

For a larger app, run `/interview` before `/bootstrap-project`.

If you plan to build several apps, fork this repository instead of using the template button. A fork is your own copy of the workflow, and `/retro` can send improvements to it. See [one-time setup](docs/GUIDE.md#one-time-setup).

## What happens in a build

`/build` writes a failing test before the code. When the code is done, a second agent that did not write it reviews the change and runs the browser tests.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/build-dark.svg">
    <img alt="Inside one build: plan, then red, green and tidy up for each behaviour, then test the guards, browser tests, second agent, fix and commit" src=".github/assets/build-light.svg">
  </picture>
</p>

## Safety

A hook called git-guard checks commands before the agent runs them. It blocks force-pushes and commands that print `.env` files, and it asks you before a push, a merge or a production deploy.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/guard-dark.svg">
    <img alt="git-guard lets a commit run, asks before a push, and blocks a hidden force-push" src=".github/assets/guard-light.svg">
  </picture>
</p>

It is not a sandbox, and it cannot see inside scripts or variables. [Guardrails](docs/guardrails.md) lists what it covers and what it misses.

## Other commands

The five commands and `/retro` are the whole loop. These are available when you need them.

<details>
<summary><b>Show the other commands</b></summary>

| Command                                                  | What it does                                                       |
| -------------------------------------------------------- | ------------------------------------------------------------------ |
| `/debug`                                                 | Reproduces a bug, finds the cause and fixes it with a test         |
| `/build-spec`                                            | Builds every milestone of an approved spec while you're away       |
| `/handoff`                                               | Saves the current state and the next step for your next session    |
| `/template-sync`                                         | Brings template updates into an existing app                       |
| `/architecture-review`                                   | Finds the 3 to 5 structural changes most worth making              |
| `/explain-code`                                          | Explains how a piece of code works                                 |
| `/parallel-plan`, `/implement-task`, `/review-integrate` | Split a large feature between 2 or 3 agents, then review and merge |

</details>

The [guide](docs/GUIDE.md) covers every command.

## Scope

Callista is for one developer starting a new app. For an existing codebase, [OpenSpec](https://github.com/Fission-AI/OpenSpec) is a better fit.

Two setups are tested every week on the latest versions, both with TypeScript, Vitest and Playwright: Next.js with SQLite, and Vite with the data in the browser. Other stacks use the same commands and rules, but their setup is not tested here.

| Agent       | How far it has been tested                                                                                                  |
| ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| Claude Code | Used to build real apps, including Hanzi Writer. Passed all six [behaviour tests](docs/GUIDE.md#what-each-agent-really-did) |
| Codex       | Passed all six [behaviour tests](docs/GUIDE.md#what-each-agent-really-did). No app has been built start to finish           |
| Antigravity | Not tested. Set up from its documentation                                                                                   |

The plugins are newer. One small app has been set up and taken through its first milestone with each of the Claude Code and Codex plugins. With each, `/build-spec`'s script has also built a spec of two milestones in such an app.

## Contributing

Issues and pull requests are welcome, especially those that come from a `/retro`. See [CONTRIBUTING.md](CONTRIBUTING.md), and [SECURITY.md](SECURITY.md) for security problems.

## Credits

The planning and feedback ideas draw on [Matt Pocock's skills](https://github.com/mattpocock/skills) (MIT) and on Thariq Shihipar's interview-then-spec workflow for Claude Code.

## License

[MIT](LICENSE)

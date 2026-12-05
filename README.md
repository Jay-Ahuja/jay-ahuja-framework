# Claude Code App Template

**A complete, tested workflow for building polished apps with Claude Code, from a one-sentence idea to a live URL.** It plans before it builds, writes the tests first, gets every change independently reviewed, and keeps getting better with each project.

[![Template CI](https://github.com/YOUR-USERNAME/claude-code-app-template/actions/workflows/template-ci.yml/badge.svg)](https://github.com/YOUR-USERNAME/claude-code-app-template/actions/workflows/template-ci.yml)
[![Harness smoke (latest Next.js)](https://github.com/YOUR-USERNAME/claude-code-app-template/actions/workflows/harness-smoke.yml/badge.svg)](https://github.com/YOUR-USERNAME/claude-code-app-template/actions/workflows/harness-smoke.yml)
[![Release](https://img.shields.io/github/v/release/YOUR-USERNAME/claude-code-app-template)](https://github.com/YOUR-USERNAME/claude-code-app-template/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![The project lifecycle: bootstrap once, loop on /build, and let everything else feed it](docs/images/lifecycle.png)

## Why

AI coding agents fail in predictable ways. Each command here exists to stop one of them:

| What goes wrong                               | What stops it                                                                                                                                                        |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| It builds something other than what you meant | `/interview` questions you until every decision is made, then writes a spec, before any code                                                                         |
| It writes code that looks right but isn't     | `/build` writes the test first and proves it fails; a separate reviewer that never saw the code being written checks every change, and runs the browser tests itself |
| The codebase quietly rots                     | `/architecture-review` every few milestones, and a glossary that keeps names consistent                                                                              |
| The same mistakes keep coming back            | `/retro` turns each problem into a fix to the rules, skills or tests; `/template-sync` brings those fixes to every app                                               |
| It does something destructive                 | Permissions, plus a hook that reads the _whole_ command (`git -C . push -f` and `bash -c "…"` don't slip through), plus pre-commit checks it can't skip              |

## Quickstart

```sh
# 1. Click "Use this template" on GitHub, then:
git clone git@github.com:YOU/my-app.git && cd my-app
claude

# 2. Inside Claude Code:
/bootstrap-project a reading list where I add books and mark them read
```

Bootstrap asks a few questions, proposes a stack and a plan for your approval, then sets up the app. That includes unit and real-browser tests, seed data, CI and a pre-commit check. Finally it clones the repo fresh and proves every command passes. Then:

```
/build docs/specs/01-my-app-v1.md milestone 1
```

The full manual is **[docs/GUIDE.md](docs/GUIDE.md)**: one-time setup, every command, deployment and troubleshooting.

## Commands

|              | Command                                                  | What it does                                                                                                                                           |
| ------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Plan**     | `/interview <idea>`                                      | Questions you round by round, with a recommended answer each time, until every decision is made. Writes a spec with tracer-bullet milestones. No code. |
|              | `/bootstrap-project <idea>`                              | A short interview, then a scaffolded app with tests, seed data, CI and guardrails, checked from a fresh clone                                          |
| **Build**    | `/build <feature or spec milestone>`                     | Builds test-first in thin end-to-end slices, updates the docs, gets an independent review, commits                                                     |
|              | `/debug <symptom>`                                       | Reproduce, find the root cause with evidence, a test that fails first, fix, record the Gotcha                                                          |
|              | `/polish [area]`                                         | Screenshots of every state on mobile and desktop, light and dark; fixes accessibility and perceived speed                                              |
|              | `/explain-code <target>`                                 | How something works, and what to check if someone else had written it                                                                                  |
|              | `/handoff`                                               | Saves the verified state and the next step, so the next session starts instantly                                                                       |
| **Parallel** | `/parallel-plan`, `/implement-task`, `/review-integrate` | Splits a big feature into 2–3 agents in separate worktrees, then reviews every branch independently and merges them                                    |
| **Improve**  | `/retro`                                                 | Turns what went wrong into fixes to the environment, and marks the ones every future app needs                                                         |
|              | `/architecture-review`                                   | The 3–5 structural changes most worth making, ranked by payoff                                                                                         |
|              | `/template-sync`                                         | Pulls newer template versions into an existing app, keeping your customisations                                                                        |
| **Ship**     | `/deploy [host]`                                         | Production fixes, a wizard for the account steps only you can do (secrets never pass through the chat), push with approval, live smoke tests           |

## How it stays trustworthy

- **Checked on real projects.** Every rule here traces back to a real problem found while building an app (see the [CHANGELOG](CHANGELOG.md)). The [Shelf example app](https://github.com/YOUR-USERNAME/shelf) shows the whole loop in its git history: bootstrap, builds written test-first, reviewer findings and their fixes, a retro.
- **The template tests itself.** CI checks every skill's frontmatter, every slash command and file reference, the manifest and the version, plus 48 tests for the git-guard hook and the sync script.
- **A weekly run against the latest Next.js.** It applies `docs/reference/` to a fresh `create-next-app` and runs everything: checks, build, browser tests twice, live mode and the pre-commit hook. When a framework release breaks something, the badge goes red before your next app does.

## Scope, honestly

- **Tested reference files:** Next.js + TypeScript + SQLite + Vitest + Playwright, deployed on Vercel. Other stacks get the same rules and skills, and bootstrap translates the reference files, but those translations aren't tested here.
- **Built for one developer** working with Claude Code. Parallel mode tops out at about 2–3 agents, which is what one person can review.
- **`/interview` hasn't yet been through a long live session.** Feedback welcome.

## Keeping apps up to date

Apps record the template version they came from (`Template: <url> vX.Y.Z` in CLAUDE.md). Run `/template-sync` in an app to upgrade it:

- files you never touched update automatically
- files you changed get a merge draft to resolve
- files that are partly yours (CLAUDE.md, settings, rules) get the upstream change folded in, never pasted over

[`template.json`](template.json) defines which file is which.

## Contributing

Issues and PRs are welcome, especially ones that come from a real retro. See [CONTRIBUTING.md](CONTRIBUTING.md); every change is checked on a real project. Security issues with the guardrails: [SECURITY.md](SECURITY.md). Release process: [MAINTAINING.md](MAINTAINING.md).

## Credits

The planning and feedback ideas draw on **[Matt Pocock's skills](https://github.com/mattpocock/skills)** (MIT): grilling before building, tracer-bullet tickets, test-first slices, retros and architecture reviews. They also draw on **Thariq Shihipar's** interview-then-spec workflow for Claude Code. Everything here was written from scratch for this workflow, and changed by what broke in real use.

## License

[MIT](LICENSE)

# Callista for Claude Code

A five-command workflow for building apps: interview, set up, build test-first with an independent review, polish and deploy.

## Install

```sh
claude plugin marketplace add Jay-Ahuja/callista
claude plugin install callista@callista
```

## Start an app

Open Claude Code in a new, empty folder and type:

```
/callista:bootstrap-project a reading list where I add books and mark them read
```

It first adds the files Callista keeps in each app: AGENTS.md, the testing, frontend and backend rules, and the project docs. It never changes a file that's already there. In a project without them, the skills stand down, except `/callista:explain-code`, which only reads.

## Good to know

**git-guard runs in every project while the plugin is on,** not only in Callista's. It blocks force-pushes and commands that print `.env` files, and asks before a push, a merge or a production deploy.

An app made from the Callista template already has its own copy of the skills. Don't use the plugin there.

## Update

```sh
claude plugin marketplace update callista
claude plugin update callista@callista
```

This updates the plugin. It doesn't update the files it added to your apps. To go on with a run after an update, ask `/callista:build-spec` for its command again: the one a run printed names the old version's copy of the script.

The full guide: https://github.com/Jay-Ahuja/callista/blob/main/docs/GUIDE.md. This folder is built from the files in https://github.com/Jay-Ahuja/callista, so send changes there.

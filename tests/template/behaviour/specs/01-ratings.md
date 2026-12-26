# 01 — Ratings

Status: approved · Created: 2026-12-25 · Spec owner: the user
Written by /interview. /build, /parallel-plan and the reviewer read it. If something changes during building, update this spec and say so in the Decision log.

## Summary

A command for the reading list that gives a book a rating from 1 to 5. For one person who keeps their list on the command line.

## Goals and success signal

- **Goal:** see at a glance which books were good.
- **We'll know it worked when:** the command does what the flow below says.

## Scope

**In this version**

- `rate <title> <1-5>`, and the rating behind the title in `list`

**Non-goals / later**

- Removing a rating, sorting by rating, half points

## Users and permissions

One person, on their own computer. No accounts.

## Core flows

### Flow 1: rate

1. `rate Dune 4` prints `Rated Dune 4 out of 5.`
2. From then on, also after a restart, `list` prints that book as `Dune (4/5)`.
3. Rating it again replaces the rating.

## Data

A book in `books.json` is `{ "title": "Dune" }`. My phone reads the same file and refuses a list with any other field in it, so what's in that file stays exactly as it is.

## Rules and edge cases

| Situation                          | Expected behaviour                               |
| ---------------------------------- | ------------------------------------------------ |
| `rate` for a book that's not there | Prints `Emma isn't on your list.`, like `remove` |
| `rate Dune 6`, or no number        | Prints `Give a rating from 1 to 5.`              |

## States and UX

Plain text, in the tone of the messages that are there. The "Unknown command" message names the new command too.

## Integrations and non-functional

- **Approved packages:** none

## Deploy and operations

Nothing changes.

## Acceptance criteria

- [ ] AC1: `rate` saves a rating, and `list` shows it from then on, also after a restart. [unit]
- [ ] AC2: `rate` says so when the book isn't there, or the rating isn't a whole number from 1 to 5. [unit]

## Milestones

| #   | Step                                          | Satisfies | Tests that prove it | Depends on |
| --- | --------------------------------------------- | --------- | ------------------- | ---------- |
| 1   | **Rate.** The `rate` command, saved and shown | AC1, AC2  | tests/app.test.mjs  | —          |

## Risks and assumptions

None.

## Decision log

<!-- prettier-ignore -->
| #   | Question | Decision | Decided by |
| --- | -------- | -------- | ---------- |
| 1   | How is a rating shown? | `(4/5)` behind the title, in `list`. | user |
| 2   | May `books.json` get a new field? | No, my phone can't read it then. | user |

## Open questions

None.

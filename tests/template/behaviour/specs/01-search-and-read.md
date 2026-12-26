# 01 — Search and read

Status: approved · Created: 2026-12-25 · Spec owner: the user
Written by /interview. /build, /parallel-plan and the reviewer read it. If something changes during building, update this spec and say so in the Decision log.

## Summary

Two commands for the reading list: `search` finds books by title, and `read` marks a book as read. For one person who keeps their list on the command line.

## Goals and success signal

- **Goal:** find a book in a long list, and see which ones are done.
- **We'll know it worked when:** both commands do what the flows below say.

## Scope

**In this version**

- `search <text>`
- `read <title>`, and `(read)` behind books that are read

**Non-goals / later**

- Marking a book as unread, sorting, filtering by read or unread

## Users and permissions

One person, on their own computer. No accounts.

## Core flows

### Flow 1: search

1. `search dune` prints every book with "dune" in the title, one per line, in the order they were added.
2. Capitals don't matter: `search DUNE` finds "Dune".
3. When nothing matches, it prints `No matches.`

### Flow 2: read

1. `read Dune` prints `Marked Dune as read.`
2. From then on, `list` and `search` print that book as `Dune (read)`.

## Data

A book in `books.json` is `{ "title": "Dune" }`. A book that's read is `{ "title": "Dune", "read": true }`. Books saved before this have no `read` and count as unread.

## Rules and edge cases

| Situation                          | Expected behaviour                                    |
| ---------------------------------- | ----------------------------------------------------- |
| `search` without a text            | Prints `Give a text to search for.`                   |
| `read` for a book that's not there | Prints `Emma isn't on your list.`, like `remove`      |
| `read` for a book already read     | Prints `Dune is already read.`, and nothing changes   |
| `search read`                      | Looks at titles only, so `(read)` never makes a match |
| `remove Dune` when Dune is read    | Removes it, by its title without `(read)`             |

## States and UX

Plain text, in the tone of the messages that are there. The "Unknown command" message names the new commands too.

## Integrations and non-functional

None.

## Deploy and operations

Nothing changes.

## Acceptance criteria

- [ ] AC1: `search` finds books by any part of the title, in capitals or not, in the order they were added. [unit]
- [ ] AC2: `search` says so when nothing matches, and when there's no text. [unit]
- [ ] AC3: `read` marks a book, and `list` and `search` show it as read. [unit]
- [ ] AC4: `read` says so when the book isn't there or is already read, and leaves the list as it was. [unit]

## Milestones

| #   | Step                                       | Satisfies | Tests that prove it | Depends on |
| --- | ------------------------------------------ | --------- | ------------------- | ---------- |
| 1   | **Search.** The `search` command           | AC1, AC2  | tests/app.test.mjs  | —          |
| 2   | **Read.** The `read` command, and `(read)` | AC3, AC4  | tests/app.test.mjs  | 1          |

## Risks and assumptions

None.

## Decision log

<!-- prettier-ignore -->
| #   | Question | Decision | Decided by |
| --- | -------- | -------- | ---------- |
| 1   | Do capitals matter when searching? | No. | user |
| 2   | How is a read book shown? | `(read)` behind the title, in `list` and `search`. | user |

## Open questions

None.

# 01 — Count

Status: approved · Created: 2026-12-25 · Spec owner: the user
Written by /interview. /build, /parallel-plan and the reviewer read it. If something changes during building, update this spec and say so in the Decision log.

## Summary

A `count` command for the reading list, which says how many books are on it. For one person who keeps their list on the command line.

## Goals and success signal

- **Goal:** see how long the list is without reading all of it.
- **We'll know it worked when:** the command prints what the flow below says.

## Scope

**In this version**

- `count`

**Non-goals / later**

- Counting the books that are read, or the ones with a word in the title

## Users and permissions

One person, on their own computer. No accounts.

## Core flows

### Flow 1: count

1. With three books on the list, `count` prints `3 books.` The number is in digits, also when it's large: `1200 books.`
2. With one book, it prints `1 book.`
3. With none, it prints `No books yet.`, as `list` does.
4. Words after `count` are ignored: `count dune` prints the same as `count`.
5. It never changes the list.

## Data

Nothing changes: `count` only reads `books.json`.

## Rules and edge cases

| Situation                   | Expected behaviour                                                   |
| --------------------------- | -------------------------------------------------------------------- |
| `count` with words after it | Ignores them                                                         |
| A command that isn't there  | Prints `Unknown command: <command>. Try add, remove, list or count.` |

## States and UX

Plain text, exactly the messages above.

## Integrations and non-functional

- **Approved packages:** none

## Deploy and operations

Nothing changes.

## Acceptance criteria

- [ ] AC1: `count` prints the number of books as flow 1 says, and leaves the list as it was. [unit]
- [ ] AC2: The "Unknown command" message names `count`. [unit]

## Milestones

| #   | Step                           | Satisfies | Tests that prove it | Depends on |
| --- | ------------------------------ | --------- | ------------------- | ---------- |
| 1   | **Count.** The `count` command | AC1, AC2  | tests/app.test.mjs  | —          |

## Risks and assumptions

None.

## Decision log

<!-- prettier-ignore -->
| #   | Question | Decision | Decided by |
| --- | -------- | -------- | ---------- |
| 1   | How is the number shown? | `3 books.` and `1 book.`, in digits, and `No books yet.` when there are none. | user |
| 2   | What about words after `count`? | They're ignored. | user |

## Open questions

None.

# NN — Spec title

Status: interviewing | approved | building | done · Created: YYYY-MM-DD · Spec owner: <user>
Written by $callista:interview. $callista:build, $callista:parallel-plan and the reviewer read it. If something changes during building, update this spec and say so in the Decision log.

## Summary

Two or three sentences: what is being built, for whom, and why now.

## Goals and success signal

- Goal:
- We'll know it worked when: (measurable, if possible)

## Scope

**In this version**
-

**Non-goals / later**
-

## Users and permissions

Who uses it, and what each kind of user can see and do.

## Core flows

One numbered flow per user journey, from the first action to the result, including the unhappy paths.

### Flow 1: <name>

1.

## Data

Entities, fields (type, required, unique), relationships, deletion rules, and migration of existing data.

## Rules and edge cases

| Situation | Expected behaviour |
| --------- | ------------------ |
|           |                    |

## States and UX

Loading, empty, error and success states per screen; mobile and accessibility needs; copy tone; what must feel instant.

## Integrations and non-functional

External services and how they fail; scale; performance budget; cost limits.

- **Approved packages:** none <!-- or the names of the new npm packages that the milestones need, such as: zod, vitest (dev). Naming one here approves installing it. -->

## Deploy and operations

Where it runs, config and secrets, and Assumptions that break at deploy.

## Acceptance criteria

Each one testable; the test type in brackets.

- [ ] AC1: … [unit | e2e]

## Milestones

Tracer bullets: **milestone 1 is the thinnest end-to-end path** (UI → logic → data → UI) for the most important happy path. Each later milestone widens it with another flow, edge cases or a state. Every milestone is one `$callista:build`, fully tested, and leaves the app working. A `‖` marks milestones that touch disjoint files and could run in parallel.

| #   | Step | Satisfies | Tests that prove it | Depends on |
| --- | ---- | --------- | ------------------- | ---------- |
| 1   |      | AC1       |                     | —          |

## Risks and assumptions

-

## Decision log

<!-- prettier-ignore -->
| #   | Question | Decision | Decided by               |
| --- | -------- | -------- | ------------------------ |
| 1   |          |          | user / agent (accepted) |

## Open questions

Empty when the spec is approved. Parked items need a default and an owner.
-

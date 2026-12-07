# 0002. An activity record shares the transaction of the change it describes

Status: accepted

## Context

The console records each write in an append-only activity trail. A record written after the change, or on another connection, can be lost while the change stands, or can exist for a change that rolled back.

## Decision

`recordActivity` in `packages/db/src/console.ts` takes the caller's transaction, never a database handle, so the type allows no other path. A set route writes one statement for the whole set, not one per row, so a hundred-row ban does not hold the owner lock over a hundred round trips. `packages/scripts/src/console-roles.ts` cannot import `@packages/db` from the repo root, so it writes the same row by hand in one transaction, and `.tests/packages/scripts/src/console-roles.test.ts` fails if its sentences drift from `packages/db/src/console.ts`.

## Consequences

An event always means the change happened, and a change cannot happen unrecorded. A new write path takes a transaction first. The trail is a readable list of console writes: it makes no claim of completeness, retention or tamper-evidence, which is why it is called activity and not an audit log.

# 0003. A fork's sync records what the CLI wrote in a ledger

Status: accepted

## Context

`zerostarter sync` overlays the starter onto a fork. It rebrands each skill's prose and prepends a note, so a synced skill never matches upstream byte for byte, and comparing prose cannot tell a fork's edit from an upstream change. Without a record, sync either overwrites the fork's own work or freezes every skill.

## Decision

The CLI keeps a ledger beside the skills (`.agents/skills/.sync.json`). Per skill, and for the agent guide under its own path, it holds the branch synced from, the hash of the upstream file, and the hash of the file as written; hashes use line-ending-normalized text. `packages/cli/src/skills.ts` writes it and reads it before the overlay, which overwrites the evidence. A skill edited since the CLI wrote it, one whose sync note was removed, or one the fork authored is restored and left alone. A fork last synced before the ledger has no entries, so sync takes the update on a guess and names those skills. `bun packages/scripts/src/skills-manager.ts --outdated` reads the same ledger and compares against the ref each entry was synced from. The ledger is per-fork state, so `.gitpickignore` keeps the starter's copy out of a fork.

## Consequences

A fork's edits survive a sync, and a skill reads as behind only when upstream moved. Removing the sync note is the documented opt-out. A change to how a skill is rebranded changes what sync writes, so the ledger's hashes must keep following the written file.

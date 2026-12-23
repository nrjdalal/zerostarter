---
name: delete-comment
description: Delete code comments by category. Use when the starter's CI fails on a file's comment lines, or to repeat the comment sweep on a path.
source: local
---

# Delete Comment

In the canonical starter, the `cli-check` workflow runs `packages/scripts/src/count-comments.ts`, which counts each tracked source file's comment lines and fails a file that holds more than the same file on `origin/canary`. A file new to `canary` holds none. Directives (`oxlint-`, `eslint-`, `@ts-`, `/// <reference`, `biome-ignore`, `#region`), a marker on one line in uppercase with its text after the colon (a local why as `// WHY: <fact>`, a kept order as `// KEEP ORDER: <reason>`, or either in `{/* */}` in JSX) and the Apache licence block are not counted. Every file is held, shadcn's included: `bun run sync:shadcn` drops each counted comment from what the CLI writes. Run it by hand with `bun packages/scripts/src/count-comments.ts`; with no `origin/canary` it prints one line and skips. A project does not take the count, so there the sweep below is a choice.

## Sweep a path

1. List the comments under the path. Done when each one has a category below.
2. Categorise each comment:
   - **Tautology**: repeats what the code already shows: deleting it loses no fact the code in this file does not show. A line that states another module's behaviour (an API's shape, a library's contract, a cleanup guarantee) fails that test, so it is a local why.
   - **Stale**: names code or behaviour that no longer exists.
   - **Excuse**: explains away a hacky implementation, so the hack spreads.
   - **Decision**: records a non-obvious choice. A decision that spans files is cross-file; one that explains a single line is a local why.
3. Act on each category:
   - Tautology, Stale: delete the comment.
   - Excuse: delete the comment and file one GitHub issue that names the file and the fix.
   - Decision, cross-file: write an ADR (below), then delete the comment.
   - Decision, local why: keep it as one `// WHY: <fact>` line, unless deleting it loses no fact the code in this file does not show.
4. Run `bun run lint`, and in the starter `bun packages/scripts/src/count-comments.ts`. Done when each exits 0.

## Write an ADR

One file per decision, `.github/notes/adr/NNNN-<slug>.md`, numbered next after the highest; its README holds the shape. Done when the file states the context, the decision and the consequences, and names the files it governs.

# Patching globals.css with a CSS parser

- Status: icebox
- Links: #967 (closed into this entry)

## Concern

`packages/scripts/src/shadcn-customize.ts` patches the TSX that `bun run sync:shadcn` writes with ts-morph, by node shape, so reordering cannot break it. Its three `globals.css` overrides are text swaps instead: `--font-sans` and the light `--muted-foreground` are each replaced on one exact line, and the `--sidebar` line in `:root` and in `.dark` is matched by an anchored pattern. If a shadcn sync reformats any of them, the guard throws, and it throws only after the sync has already rewritten `components/ui/`.

## Context

Parsing `globals.css` with PostCSS and setting the three custom properties on the `:root` and `.dark` rules would make line breaks, spacing and rule order stop mattering. That is a new dependency for a few lines that have not changed shape in any sync so far, and the guard already fails loudly rather than writing a wrong file.

## Open question

Whether a parser is worth a dependency before a sync reformats these lines, or only once one does. Unmeasured: no sync has tripped the guard yet.

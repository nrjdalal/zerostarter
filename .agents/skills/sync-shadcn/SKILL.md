---
name: sync-shadcn
description: Run and reconcile the shadcn component sync (`bun run sync:shadcn`). Use when refreshing shadcn components, or when a sync regresses a local customization or breaks the build.
source: local
---

# Shadcn Sync

`bun run sync:shadcn` tears the whole `ui/` layer down to the registry and re-applies every local override programmatically. It is **self-reconciling**: a clean tree goes in, a clean tree comes back. The only diff you should ever see is **the residual**, a genuine registry change: a component update, or a new item with its files.

Under the hood the command is `bun packages/scripts/src/sync-shadcn.ts && bun i`. The script, in `web/next`, removes `components.json` and `src/components/ui` -> `shadcn init` -> `shadcn add -a --overwrite`; then, at repo root, `packages/scripts/src/shadcn-customize.ts` -> `bun run format` (bun fmt). It stops at the first step that fails. The trailing `bun i` belongs to the wrapper, not the script: it reconciles the lockfile after `customize.ts` restores it from HEAD.

## Procedure

1. **Run** on a clean tree: `bun run sync:shadcn`. It stops when a file it can rewrite has uncommitted changes, so commit or stash them first.
2. **Review** `git status` and `git diff`; expect both empty. Every non-empty hunk must be a real registry change, never override churn. `shadcn add -a` also writes a new item's files outside `ui/` (`src/hooks/`, `src/lib/`); when one lands on a local file's path, move the local code elsewhere and keep the registry's file. `--overwrite` is what lets those files through without a terminal: without it `add` asks before replacing an existing one (`src/hooks/use-highlighted-code.ts`), and with no one to answer it exits 0 having written only part of `ui/`, so the run looks green while the diff deletes most components.
3. **Type-check**: `cd web/next && bun run build` (or `bun run check-types`), which covers every `.tsx`, including unused ones like `calendar.tsx`. Must pass.
4. **Commit** only the residual registry deltas.

## What `shadcn-customize.ts` reconciles

Three strategies. Each guard is idempotent and throws when its target is absent, so an upstream shape change **fails loudly** rather than silently dropping an override.

**Restore from HEAD** (`RESTORE` list), files the sync re-scaffolds but we own outright:

- `bun.lock` + `web/next/package.json` + root `package.json`: `add -a` rewrites deps off `catalog:` to pinned ranges, and adds every dependency a registry item declares to the root catalog even when no component imports it (`chart` declares `recharts@3.8.0`, below the catalog's range). The root `catalog` is the source of truth, so reset all three to HEAD. A dependency a component really needs still surfaces: step 3's type-check fails, and the catalog is bumped by hand, as #796 did for `@shadcn/react`.
- `web/next/src/app/layout.tsx`: `init` injects `next/font/google`; we self-host instead (see the `fonts` skill).
- `web/next/src/lib/utils.ts`: `init` drops the repo helpers `slugify` and `isActive` (and internal `generateId`).

**Patch in place**, registry components we extend, located by AST shape with ts-morph (so attribute or param reordering can't break them) plus one guarded string swap for CSS:

- `checkbox.tsx`, the indeterminate state: UI SDK sets `data-indeterminate` (never `data-checked`), so the registry's check-only indicator paints a partial selection identically to a checked one. Fills the box on `data-indeterminate` and swaps the glyph to a minus. The guard tests for the patch before the target, since the swapped-in ternary still contains the `<RiCheckLine />` it replaced.
- `spinner.tsx`, `React.ComponentProps<RemixiconComponentType>` typing
- `sidebar.tsx`, optional `children` label on `SidebarTrigger`, typed as a React node, since UI SDK's `Button` also takes a render function there
- `sidebar.tsx`, `SidebarMenuButton`'s tooltip turned off while the sidebar is expanded or on a phone: the registry passes `hidden` to `TooltipContent`, but UI SDK removes that attribute itself on open and leaves React to restore it on close, which a prop pinned to `true` never does, so the tooltip stays on screen. The patch moves the condition to a controlled `Tooltip`: `disabled` stops it opening, and `open` drops to false when the sidebar expands under an open tooltip, which `disabled` alone leaves open.
- `globals.css`, `--font-sans` repointed at the brand DM Sans variable (`--font-dm-sans`), and both `--sidebar` lines (`:root` + `.dark`) flushed to `var(--background)` (PR #566)

**Vendor**, `web/next/src/app/shadcn.css` (`packages/scripts/src/shadcn-css.ts`): the app's own copy of `shadcn/tailwind.css`, so the app has no `shadcn` dependency. Each run rewrites it from the shadcn package `init` installed, with that version, licence and copyright in its header. It points the `@import "shadcn/tailwind.css"` that `init` re-adds at `./shadcn.css`, or drops it when that import is already there, so one copy stays. Then it removes the package from `node_modules`. It throws when the package no longer exports `tailwind.css` or is no longer MIT. Its usual diff is the header's version line.

`calendar.tsx` carries no override and tracks the registry as-is (it is UI SDK's own calendar, with no `react-day-picker`).

## Notes

- **Add overrides only through `shadcn-customize.ts`**, never by hand, because `add -a` overwrites `ui/` every run. Extend the `RESTORE` list, or add a fail-loud ts-morph patch (or guarded CSS string swap).
- `add -a` re-adds ALL components, so unused ones (`calendar.tsx`, `chart.tsx`, …) reappear every run. That is expected; do not delete them to chase a dead-code report.

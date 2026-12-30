---
name: sync-shadcn
description: Run and reconcile the shadcn component sync (`bun run sync:shadcn`). Use when refreshing shadcn components, or when a sync regresses a local customization or breaks the build.
source: local
---

# Shadcn Sync

`bun run sync:shadcn` tears the whole `ui/` layer down to the registry and re-applies every local override programmatically. It is **self-reconciling**: a clean tree goes in, a clean tree comes back. The only diff you should ever see is **the residual**, a genuine registry change: a component update, or a new item with its files.

Under the hood the command is `bun packages/scripts/src/sync-shadcn.ts && bun i`. The script, in `web/next`, removes `components.json` and the `ui` alias folder -> `shadcn init` -> `shadcn add -a --overwrite`; then, at repo root, `packages/scripts/src/shadcn-customize.ts` -> `bun run format` (bun fmt). Every path comes from `components.json`'s aliases through `web/next/tsconfig.json`'s `paths` (`shadcnPaths` in `packages/scripts/src/shadcn-conform.ts`), so a new registry file needs no new line anywhere. It stops at the first step that fails. The trailing `bun i` belongs to the wrapper, not the script: it reconciles the lockfile after `shadcn-customize.ts` restores it from HEAD.

## Procedure

1. **Run** on a clean tree: `bun run sync:shadcn`. It stops on any uncommitted or untracked file, since `shadcn-customize.ts` reads every change after the CLI runs as the CLI's own; commit or stash first.
2. **Review** `git status` and `git diff`; expect both empty. Every non-empty hunk must be a real registry change, never override churn. `shadcn add -a` also writes a new item's files outside `ui/` (`src/hooks/`, `src/lib/`); when one lands on a local file's path, move the local code elsewhere and keep the registry's file. `--overwrite` is what lets those files through without a terminal: without it `add` asks before replacing an existing one (`src/hooks/use-highlighted-code.ts`), and with no one to answer it exits 0 having written only part of `ui/`, so the run looks green while the diff deletes most components.
3. **Type-check**: `cd web/next && bun run build` (or `bun run check-types`), which covers every `.tsx`, including unused ones like `calendar.tsx`. Must pass.
4. **Commit** only the residual registry deltas.

## What `shadcn-customize.ts` reconciles

Four strategies. Each guard is idempotent and throws when its target is absent, so an upstream shape change **fails loudly** rather than silently dropping an override.

**Restore from HEAD**, derived from `git status` after the CLI runs: every tracked file it changed outside the `hooks`, `lib` and `ui` alias folders (bar `components.json` and the Tailwind CSS file), plus the `utils` alias file. Today that is:

- `bun.lock` + `web/next/package.json` + root `package.json`: `add -a` rewrites deps off `catalog:` to pinned ranges, and adds every dependency a registry item declares to the root catalog even when no component imports it (`calendar` declares `date-fns`; `react-day-picker` 10 needs no such peer). The root `catalog` is the source of truth, so reset all three to HEAD. A dependency a component really needs still surfaces: step 3's type-check fails, and the catalog is bumped by hand, as it once was for `@shadcn/react`.
- `web/next/src/app/layout.tsx`: `init` injects `next/font/google`; we self-host instead (see the `fonts` skill).
- `web/next/src/lib/utils.ts`: `init` drops the repo helpers `slugify` and `isActive`.

**Patch in place**, registry components we extend, located by AST shape with oxc-parser (so attribute or param reordering can't break them) and edited through `splice`, which applies span edits from the last to the first, plus one guarded string swap for CSS. Each patch is a pure function in `shadcn-conform.ts` with its test:

- `button.tsx`, Base UI render wiring (`render`, `nativeButton={!render}`, `render={render}`), and `aria-disabled:pointer-events-none aria-disabled:opacity-50` in `buttonVariants`, so a `focusableWhenDisabled` button, which Base UI marks `aria-disabled` in place of `disabled`, keeps the disabled look
- `calendar.tsx`, `ref={ref}` on the day's `Button`: the registry makes the ref that focuses the day an arrow key moves to and never passes it on, so the arrow keys do not move the focus
- `checkbox.tsx`, the indeterminate state: Base UI sets `data-indeterminate` (never `data-checked`), so the registry's check-only indicator paints a partial selection identically to a checked one. Fills the box on `data-indeterminate` and swaps the glyph to a minus. The guard tests for the patch before the target, since the swapped-in ternary still contains the `<RiCheckLine />` it replaced.
- `spinner.tsx`, `React.ComponentProps<RemixiconComponentType>` typing
- `sidebar.tsx`, optional `children` label on `SidebarTrigger`, and `inert={isMobile && openMobile}` on the `sidebar-wrapper` div: the mobile sidebar is a modal sheet, so the page behind it leaves the tab order and the accessibility tree while it is open
- `sidebar.tsx`, `isMobile` out of `SidebarContext`: `useSidebar` reads it from `useIsMobile`, and the toggle from `readIsMobile`. A phone's width is known only after the first render, and React drops a page that is not ready yet, and builds it again, when a context around it changes.
- `sidebar.tsx`, optional `children` label on `SidebarTrigger`, and `group-data-[collapsible=icon]:pointer-events-none` on `SidebarGroupLabel`: a collapsed rail hides each group label by opacity over the group's first icon, where it still takes the pointer and that icon's tooltip never opens
- `toast.tsx`, `aria-hidden={undefined}` on `ToastPrimitive.Close`: Base UI's `Toast.Close` sets `aria-hidden` while the stack is collapsed and the button is unfocused, yet keeps it in the tab order, so a screen reader skips it. The explicit `undefined` wins Base UI's prop merge and drops the attribute; the icon keeps its own `aria-hidden`.
- `toast.tsx`, `z-60` for `z-50` on `ToastPrimitive.Viewport`: the registry gives toasts the layer of every dialog, sheet and menu, and one of those that opens after the page loads then draws over them.
- `use-mobile.ts`, `useIsMobile` on `useSyncExternalStore` (`patchUseMobile`): the registry copies the media query into state from an effect, so each mount renders twice and the first render reads desktop. The patch subscribes to `(min-width: 48rem)`, the query behind the CSS `md:`, so both follow the browser's text size, and reads it in render, `false` on the server. It is the one patch in the `hooks` alias folder, so `shadcnPaths` returns that folder too.
- `globals.css`, `--font-sans` repointed at the brand DM Sans variable (`--font-dm-sans`), and both `--sidebar` lines (`:root` + `.dark`) flushed to `var(--background)`
- `globals.css`, the light `--muted-foreground` darkened from `oklch(0.556 0 0)` to `oklch(0.54 0 0)` so muted text holds 4.5:1 on `--muted`

**Vendor**, `shadcn.css` beside the Tailwind CSS file `components.json` names, `web/next/src/app/shadcn.css` today (`packages/scripts/src/shadcn-css.ts`): the app's own copy of `shadcn/tailwind.css`, so the app has no `shadcn` dependency. Each run rewrites it from the shadcn package `init` installed, with that version, licence and copyright in its header. It points the `@import "shadcn/tailwind.css"` that `init` re-adds at `./shadcn.css`, or drops it when that import is already there, so one copy stays. Then it removes the package from `node_modules`. It throws when the package no longer exports `tailwind.css` or is no longer MIT. Its usual diff is the header's version line.

**Conform**, every `.ts`/`.tsx` file the CLI wrote in the alias folders (`shadcn-conform.ts`), so the lint rules hold for shadcn's files as for the rest of the repo, but for the one `ui/` override below:

- a namespace import (`import * as React`) becomes named imports, `import type { ... }` for a name used only as a type; it throws when the namespace is used whole, another name is imported beside it, or a member's name clashes with a local
- a function declaration becomes a `const` arrow; it throws on a generator, an overload, `this` or `arguments`, or a call its own scope makes before the declaration (a `const` would not be ready yet); a call from a nested function that runs at load is outside that check
- every comment the parser finds and `check-comments.ts`' skip rule counts is dropped, `{/* */}` in JSX included, and a dropped comment holding a line break leaves a line break, so a statement's meaning holds, while text in JSX that looks like a comment stays; directives and `WHY:` / `KEEP ORDER:` markers stay; it throws when a drop would change the text a JSX element renders
- then `oxlint --fix` runs to a fixed point (it throws after 5 passes, or when a rule it cannot fix still fails), then `sort-check.ts --fix`, which also sorts `components.json`

Each of the three transforms throws when the CLI wrote nothing for it, so a registry that drops a form fails the sync and the step can go. A file the CLI writes identical to HEAD is left alone: HEAD already passes lint.

ui/ keeps shadcn's `export { ... }` lists: `local/export-at-declaration` is off for `web/next/src/components/ui/**` in `.oxlintrc.jsonc`, since ui/ is vendored code that the sync keeps as close to the registry as it can, so no step moves an export onto its declaration.

`calendar.tsx` tracks the registry but for its one patch above (we pin `react-day-picker` to `^10`; the registry component is v10-compatible).

## Notes

- **Add overrides only through `shadcn-customize.ts`**, never by hand, because `add -a` overwrites `ui/` every run: add a fail-loud oxc-parser patch to `shadcn-conform.ts` (or a guarded CSS string swap). A patch runs on the registry's raw output, before the conform step.
- **Test a new patch on the CLI's raw output**, not on the committed file: the CLI writes `{children ?? (<Icon/>)}` with brackets that oxc-parser keeps as a `ParenthesizedExpression` and `bun fmt` strips later, so a test on the formatted file passes while a real sync throws. Get the raw file in about a minute: in a scratch folder, make a stub project (`package.json`, a `tsconfig.json` with an `@/*` path, `src/app/globals.css`, `src/lib/utils.ts`, `next.config.ts`, this repo's `components.json`, and `.npmrc` with `legacy-peer-deps=true`), run `bunx --bun shadcn@latest add <component> --yes --overwrite --silent` there, then feed that file through the patch chain and diff it against the committed one.
- **A new lint rule** that shadcn's files break gets a conform transform in `shadcn-conform.ts`, with its test in `.tests/packages/scripts/src/shadcn-conform.test.ts`; the sync stops on the rule until it has one.
- `add -a` re-adds ALL components, so unused ones (`calendar.tsx`, `chart.tsx`, …) reappear every run. That is expected; do not delete them to chase a dead-code report.

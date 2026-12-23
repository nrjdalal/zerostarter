import { join } from "pathe"

import {
  parse,
  patchButton,
  patchCalendar,
  patchCheckbox,
  patchSidebar,
  patchSpinner,
  patchToast,
  patchUseMobile,
  shadcnPaths,
  splice,
  toArrow,
  uncomment,
  unnamespace,
} from "@/shadcn-conform"
import type { Edit, Tree } from "@/shadcn-conform"
import { vendorShadcnCss } from "@/shadcn-css"

// Re-applies every local override after `sync-shadcn.ts` wipes ui/ and re-scaffolds the app, then holds what the CLI wrote to the repo's lint rules.
// Four strategies:
//   restore, files the CLI wrote outside the ui, hooks and lib aliases (bar components.json and the Tailwind CSS file), and the utils alias file; reset to HEAD.
//   patch  , registry components we extend; oxc-parser locates the TSX nodes by shape (not text) and each edit splices its span so attribute/param reordering can't break them.
//   vendor , shadcn.css, the app's copy of shadcn/tailwind.css, rewritten from the package init installed (shadcn-css.ts).
//   conform, every TS file the CLI wrote: named imports for a namespace, a const arrow for a function, no comment check-comments counts, then oxlint --fix to a fixed point and sort-check --fix.
// Each step is idempotent and throws if its target is absent, so a shadcn shape change fails the sync loudly instead of silently dropping an override. A single bun fmt pass runs after.

const log = (msg: string) => console.log(`[shadcn-customize] ${msg}`)

const WEB = "web/next"
const {
  components: COMPONENTS,
  css: GLOBALS,
  hooks: HOOKS,
  owned: OWNED,
  ui: UI,
  utils: UTILS,
} = await shadcnPaths(WEB)
const BUTTON = `${UI}/button.tsx`
const CALENDAR = `${UI}/calendar.tsx`
const CHECKBOX = `${UI}/checkbox.tsx`
const SPINNER = `${UI}/spinner.tsx`
const SIDEBAR = `${UI}/sidebar.tsx`
const TOAST = `${UI}/toast.tsx`
const MOBILE = `${HOOKS}/use-mobile.ts`

const git = (...args: string[]) => {
  const run = Bun.spawnSync(["git", ...args], { stderr: "inherit" })
  if (run.exitCode !== 0) throw new Error(`shadcn-customize: git ${args[0]} exited ${run.exitCode}`)
  return run.stdout.toString()
}

const isOwned = (path: string) =>
  OWNED.some((dir) => path.startsWith(`${dir}/`)) && !path.startsWith(`${UTILS}.`)

const changed = git("status", "--porcelain", "-uall", "-z")
  .split("\0")
  .filter(Boolean)
  .map((entry) => ({ path: entry.slice(3), tracked: !entry.startsWith("??") }))
const RESTORE = changed
  .filter(
    ({ path, tracked }) => tracked && !isOwned(path) && path !== COMPONENTS && path !== GLOBALS,
  )
  .map(({ path }) => path)
if (RESTORE.length) git("checkout", "HEAD", "--", ...RESTORE)
log(`restored from HEAD: ${RESTORE.join(", ")}`)

const WRITTEN: string[] = []
for (const { path } of changed)
  if (isOwned(path) && /\.tsx?$/.test(path) && (await Bun.file(path).exists())) WRITTEN.push(path)

const edit = async (path: string, change: (tree: Tree, path: string) => Edit[]) => {
  const text = await Bun.file(path).text()
  await Bun.write(path, splice(text, change(parse(path, text), path)))
  log(`patched: ${path}`)
}

// globals.css: three overrides init reverts. --font-sans repoints at its own DM Sans variable; --sidebar gets hardcoded light/dark defaults where we flush it with --background; light --muted-foreground darkens to pass 4.5:1 on --muted.
const patchGlobals = async () => {
  let css = await Bun.file(GLOBALS).text()

  const FONT_FROM = "--font-sans: var(--font-sans);"
  const FONT_TO = "--font-sans: var(--font-dm-sans), sans-serif;"
  if (css.includes(FONT_FROM)) css = css.replace(FONT_FROM, FONT_TO)
  else if (!css.includes(FONT_TO))
    throw new Error("shadcn-customize: --font-sans anchor not found in globals.css; shape changed")

  // one --sidebar line in :root, one in .dark; both flush to --background regardless of the default
  const SIDEBAR_LINE = /^(\s*)--sidebar: .+;$/gm
  const sidebarLines = css.match(SIDEBAR_LINE)
  if (!sidebarLines || sidebarLines.length !== 2)
    throw new Error(
      `shadcn-customize: expected 2 --sidebar lines in globals.css, found ${sidebarLines ? sidebarLines.length : 0}; shape changed`,
    )
  css = css.replace(SIDEBAR_LINE, "$1--sidebar: var(--background);")

  // WHY: shadcn's light --muted-foreground reads 4.34:1 on --muted, under WCAG's 4.5:1
  const MUTED_FROM = "--muted-foreground: oklch(0.556 0 0);"
  const MUTED_TO = "--muted-foreground: oklch(0.54 0 0);"
  if (css.includes(MUTED_FROM)) css = css.replace(MUTED_FROM, MUTED_TO)
  else if (!css.includes(MUTED_TO))
    throw new Error(
      "shadcn-customize: light --muted-foreground anchor not found in globals.css; shape changed",
    )

  await Bun.write(GLOBALS, css)
  log(`patched: ${GLOBALS}`)
}

const conform = async () => {
  const found = { comments: 0, functions: 0, namespaces: 0 }
  for (const path of WRITTEN) {
    let text = await Bun.file(path).text()
    for (let next = unnamespace(path, text); next !== null; next = unnamespace(path, text)) {
      text = next
      found.namespaces++
    }
    for (let next = toArrow(path, text); next !== null; next = toArrow(path, text)) {
      text = next
      found.functions++
    }
    const [stripped, comments] = uncomment(path, text)
    found.comments += comments
    await Bun.write(path, stripped)
  }
  for (const [kind, count] of Object.entries(found))
    if (!count)
      throw new Error(
        `shadcn-customize: the CLI wrote no ${kind} to conform; shape changed, drop that step`,
      )
  log(`conformed ${WRITTEN.length} files: ${JSON.stringify(found)}`)
}

const content = () => WRITTEN.map((path) => Bun.file(path).text())

const settle = async () => {
  for (let pass = 1; pass <= 5; pass++) {
    const before = (await Promise.all(content())).join("\0")
    Bun.spawnSync(["bunx", "oxlint", "--fix", ...WRITTEN])
    if ((await Promise.all(content())).join("\0") === before) {
      const lint = Bun.spawnSync(["bunx", "oxlint", "--deny-warnings", ...WRITTEN], {
        stdout: "inherit",
      })
      if (lint.exitCode !== 0)
        throw new Error(
          "shadcn-customize: oxlint still fails on what the CLI wrote; add a conform step",
        )
      log(`oxlint --fix settled after ${pass} passes`)
      return
    }
  }
  throw new Error("shadcn-customize: oxlint --fix did not settle in 5 passes")
}

await edit(BUTTON, patchButton)
await edit(CALENDAR, patchCalendar)
await edit(CHECKBOX, patchCheckbox)
await edit(SPINNER, patchSpinner)
await edit(SIDEBAR, patchSidebar)
await edit(TOAST, patchToast)
await edit(MOBILE, patchUseMobile)
await patchGlobals()
log(`vendored: ${await vendorShadcnCss(WEB, GLOBALS)}`)
await conform()
await settle()
const sort = Bun.spawnSync(["bun", join(import.meta.dir, "sort-check.ts"), "--fix"], {
  stderr: "inherit",
  stdout: "inherit",
})
if (sort.exitCode !== 0)
  throw new Error(`shadcn-customize: sort-check --fix exited ${sort.exitCode}`)

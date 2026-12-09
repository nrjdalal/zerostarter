import {
  parse,
  patchButton,
  patchCheckbox,
  patchSidebar,
  patchSpinner,
  splice,
} from "@/shadcn-conform"
import type { Edit, Tree } from "@/shadcn-conform"
import { vendorShadcnCss } from "@/sync-shadcn-css"

// Re-applies every local override after `sync-shadcn.ts` wipes ui/ and re-scaffolds the app.
// Three strategies:
//   restore, files we own outright; shadcn's version carries nothing we want, so reset to HEAD.
//   patch  , registry components we extend; oxc-parser locates the TSX nodes by shape (not text) and each edit splices its span so attribute/param reordering can't break them.
//   vendor , shadcn.css, the app's copy of shadcn/tailwind.css, rewritten from the package init installed (sync-shadcn-css.ts).
// Each patch is idempotent and throws if its target is absent, so a shadcn shape change fails the sync loudly instead of silently dropping an override. A single bun fmt pass runs after.

const log = (msg: string) => console.log(`[sync-shadcn-customize] ${msg}`)

const UI = "web/next/src/components/ui"
const BUTTON = `${UI}/button.tsx`
const CHECKBOX = `${UI}/checkbox.tsx`
const SPINNER = `${UI}/spinner.tsx`
const SIDEBAR = `${UI}/sidebar.tsx`
const GLOBALS = "web/next/src/app/globals.css"

// init/add re-scaffold these with shadcn defaults we keep none of: a next/font/google layout, a stripped utils.ts, catalog->pinned dep drift in web/next/package.json and bun.lock, and registry-declared deps nothing imports added to the root catalog (calendar's date-fns). Reset to HEAD; a dep a component really needs fails check-types and is bumped by hand.
const RESTORE = [
  "bun.lock",
  "package.json",
  "web/next/package.json",
  "web/next/src/app/layout.tsx",
  "web/next/src/lib/utils.ts",
]
const restore = Bun.spawnSync(["git", "checkout", "HEAD", "--", ...RESTORE], {
  stderr: "inherit",
  stdin: "inherit",
  stdout: "inherit",
})
if (restore.exitCode !== 0)
  throw new Error(`sync-shadcn-customize: git checkout exited ${restore.exitCode}`)
log(`restored from HEAD: ${RESTORE.join(", ")}`)

const edit = async (path: string, change: (tree: Tree, path: string) => Edit[]) => {
  const text = await Bun.file(path).text()
  await Bun.write(path, splice(text, change(parse(path, text), path)))
  log(`patched: ${path}`)
}

// globals.css: two brand overrides init reverts. --font-sans repoints at its own Inter variable; --sidebar gets hardcoded light/dark defaults where we flush it with --background (PR #566).
const patchGlobals = async () => {
  let css = await Bun.file(GLOBALS).text()

  const FONT_FROM = "--font-sans: var(--font-sans);"
  const FONT_TO = "--font-sans: var(--font-dm-sans), sans-serif;"
  if (css.includes(FONT_FROM)) css = css.replace(FONT_FROM, FONT_TO)
  else if (!css.includes(FONT_TO))
    throw new Error(
      "sync-shadcn-customize: --font-sans anchor not found in globals.css; shape changed",
    )

  // one --sidebar line in :root, one in .dark; both flush to --background regardless of the default
  const SIDEBAR_LINE = /^(\s*)--sidebar: .+;$/gm
  const sidebarLines = css.match(SIDEBAR_LINE)
  if (!sidebarLines || sidebarLines.length !== 2)
    throw new Error(
      `sync-shadcn-customize: expected 2 --sidebar lines in globals.css, found ${sidebarLines ? sidebarLines.length : 0}; shape changed`,
    )
  css = css.replace(SIDEBAR_LINE, "$1--sidebar: var(--background);")

  await Bun.write(GLOBALS, css)
  log(`patched: ${GLOBALS}`)
}

await edit(BUTTON, patchButton)
await edit(CHECKBOX, patchCheckbox)
await edit(SPINNER, patchSpinner)
await edit(SIDEBAR, patchSidebar)
await patchGlobals()
await vendorShadcnCss("web/next")
log("vendored: web/next/src/app/shadcn.css")

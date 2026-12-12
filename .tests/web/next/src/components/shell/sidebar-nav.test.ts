import { describe, expect, test } from "bun:test"

import { join } from "pathe"

import { scan as glob } from "../../../../../glob"

const WEB = new URL("../../../../../../web/next/src/", import.meta.url)
const read = (path: string) => Bun.file(new URL(path, WEB)).text()

const scan = async (needle: string) => {
  const hits: string[] = []
  for await (const path of glob(
    "**/*.{ts,tsx}",
    join(import.meta.dir, "../../../../../../web/next/src"),
  ))
    if (!path.startsWith("components/ui/") && (await read(path)).includes(needle)) hits.push(path)
  return hits.sort()
}

describe("SidebarNav", () => {
  test("is the one place a sidebar link closes the mobile sidebar", async () => {
    expect(await scan("setOpenMobile(false)")).toEqual(["components/shell/sidebar-nav.tsx"])
  })

  test("is the one place a sidebar computes its active link", async () => {
    for (const area of ["console", "dashboard", "docs"])
      expect(await read(`components/${area}/sidebar.tsx`)).not.toContain("isActive(")
    expect(await read("components/console/sidebar.tsx")).toContain("<SidebarNav ")
    expect(await read("app/(content)/docs/layout.tsx")).toContain("<SidebarNav ")
  })

  test("styles the active link once, in its own file", async () => {
    expect(await scan("data-active:font-normal")).toEqual(["components/shell/sidebar-nav.tsx"])
  })

  test("takes one nav item shape, declared in lib/nav.ts", async () => {
    expect(await read("lib/nav.ts")).toContain("export type NavGroup")
    expect(await scan("export type NavGroup")).toEqual(["lib/nav.ts"])
  })

  test("opens a group that turns active during render, with no effect", async () => {
    const nav = await read("components/shell/sidebar-nav.tsx")
    expect(nav).toContain("if (active !== wasActive) {")
    expect(nav).not.toContain("useEffect")
  })
})

describe("sidebar slots", () => {
  test("the console's footer is ConsoleFooter, beside ConsoleHeader and ConsoleNav", async () => {
    expect(await read("components/console/sidebar.tsx")).toContain("export const ConsoleFooter")
    expect(await read("app/(console)/console/layout.tsx")).toContain("<ConsoleFooter ")
  })

  test("the app version is written once, in VersionLabel", async () => {
    expect(await scan("v{config.app.version}")).toEqual(["components/shell/version-label.tsx"])
  })

  test("docs Feedback, which opens a new tab, trails the external mark", async () => {
    const docs = await read("components/docs/sidebar.tsx")
    const footer = docs.slice(docs.indexOf("export const DocsFooter"))
    expect(footer).toContain('target="_blank"')
    expect(footer).toContain("<RiExternalLinkLine ")
  })
})

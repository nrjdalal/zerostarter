import { describe, expect, test } from "bun:test"

import { scan as glob } from "../../../../../glob"
import { fromRoot } from "../../../../../root"

const read = (path: string) => Bun.file(fromRoot("web/next/src", path)).text()

const scan = async (needle: string) => {
  const hits: string[] = []
  for await (const path of glob("**/*.{ts,tsx}", fromRoot("web/next/src")))
    if (!path.startsWith("components/ui/") && (await read(path)).includes(needle)) hits.push(path)
  return hits.sort()
}

describe("SidebarNav", () => {
  test("is the one place a sidebar link closes the mobile sidebar", async () => {
    expect(await scan("setOpenMobile(false)")).toEqual(["components/shell/sidebar-nav.tsx"])
  })

  test("the console and the docs render their list of pages", async () => {
    const sidebar = await read("components/console/sidebar.tsx")
    expect(sidebar.match(/<SidebarNav /g)?.length).toBe(2)
    expect(await read("app/(content)/docs/layout.tsx")).toContain("<SidebarNav ")
  })

  test("the public docs alone load a page as the mouse reaches its link", async () => {
    expect(await read("app/(content)/docs/layout.tsx")).toMatch(/<SidebarNav [^>]*\bwarm \/>/)
    expect(await read("components/console/sidebar.tsx")).not.toMatch(/\bwarm\b/)
  })

  test("opens a group that turns active during render, with no effect", async () => {
    const nav = await read("components/shell/sidebar-nav.tsx")
    expect(nav).toContain("if (active !== wasActive) {")
    expect(nav).not.toContain("useEffect")
  })
})

describe("sidebar footers", () => {
  test("the console's footer holds the user menu, which logs out", async () => {
    expect(await read("app/(console)/console/layout.tsx")).toContain("<ConsoleFooter ")
    expect(await read("components/console/sidebar.tsx")).toContain("<SidebarUserMenu ")
  })

  test("the docs' footer links to Feedback, in a new tab", async () => {
    const docs = await read("components/docs/sidebar.tsx")
    expect(docs).toContain('<a href={env.NEXT_PUBLIC_USERJOT_URL} target="_blank"')
  })

  test("the version label shows the app's version", async () => {
    expect(await read("components/shell/version-label.tsx")).toContain("v{config.app.version}")
  })
})

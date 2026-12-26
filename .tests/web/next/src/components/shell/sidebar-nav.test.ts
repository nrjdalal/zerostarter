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
    const console = await read("components/console/sidebar.tsx")
    expect(console.match(/<SidebarNav /g)?.length).toBe(2)
    expect(await read("app/(content)/docs/layout.tsx")).toContain("<SidebarNav ")
  })

  test("opens a group that turns active during render, with no effect", async () => {
    const nav = await read("components/shell/sidebar-nav.tsx")
    expect(nav).toContain("if (active !== wasActive) {")
    expect(nav).not.toContain("useEffect")
  })
})

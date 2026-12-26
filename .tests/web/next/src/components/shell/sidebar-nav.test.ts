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
})

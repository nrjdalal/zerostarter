import { expect, test } from "bun:test"

import { join } from "pathe"

import { scan } from "../../../../glob"

const providers = await Bun.file(
  new URL("../../../../../web/next/src/app/providers.tsx", import.meta.url),
).text()

test("a touch screen warms each ForesightJS trigger when it comes into view", () => {
  expect(providers).toMatch(
    /if \(typeof window !== "undefined"\)\s+ForesightManager\.initialize\(\{[^}]*touchDeviceStrategy: "viewport"/,
  )
})

test("ForesightJS sets no data-* attributes, since SidebarMenuButton styles data-active", () => {
  expect(providers).toContain(`setDataAttributes: false`)
})

test("the query-state adapter mounts in the app sidebar shell, around the dashboard's and the console's pages", async () => {
  const root = join(import.meta.dir, "../../../../../web/next/src")
  const importers = async (pattern: RegExp) => {
    const hits: string[] = []
    for await (const path of scan("**/*.{ts,tsx}", root))
      if (pattern.test(await Bun.file(join(root, path)).text())) hits.push(path)
    return hits.sort()
  }
  expect(await importers(/from "nuqs(\/[^"]*)?"/)).toEqual([
    "components/data-table.tsx",
    "components/shell/sidebar-shell.tsx",
  ])
  const tables = await importers(/from "@\/components\/data-table"/)
  expect(tables.length).toBeGreaterThan(0)
  for (const path of tables) expect(/^app\/\((console|protected)\)\//.test(path)).toBe(true)
  expect(providers).not.toContain("NuqsAdapter")
})

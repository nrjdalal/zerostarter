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

test("the query-state adapter mounts once, at the root, so any page can read its URL state", async () => {
  const root = join(import.meta.dir, "../../../../../web/next/src")
  const adapters: string[] = []
  for await (const path of scan("**/*.{ts,tsx}", root))
    if (/from "nuqs\/adapters\//.test(await Bun.file(join(root, path)).text())) adapters.push(path)
  expect(adapters).toEqual(["app/providers.tsx"])
  expect(providers).toContain("<NuqsAdapter>{children}</NuqsAdapter>")
})

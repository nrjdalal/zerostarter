import { expect, test } from "bun:test"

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

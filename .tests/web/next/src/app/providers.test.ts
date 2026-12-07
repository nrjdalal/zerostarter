import { expect, test } from "bun:test"

const providers = await Bun.file(
  new URL("../../../../../web/next/src/app/providers.tsx", import.meta.url),
).text()

test("a touch screen warms each ForesightJS trigger when it comes into view", () => {
  expect(providers).toContain(
    `if (typeof window !== "undefined") ForesightManager.initialize({ touchDeviceStrategy: "viewport" })`,
  )
})

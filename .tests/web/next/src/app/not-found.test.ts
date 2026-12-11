import { describe, expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../web/next/src/app/not-found.tsx", import.meta.url),
).text()

describe("web/next/src/app/not-found.tsx", () => {
  test("a console gate's not-found gets the site navbar, as an unmatched path's has", () => {
    expect(source).toContain("<GateNavbar />")
  })
})

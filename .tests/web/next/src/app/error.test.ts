import { describe, expect, test } from "bun:test"

import { fromRoot } from "../../../../root"

const source = await Bun.file(fromRoot("web/next/src/app/error.tsx")).text()

describe("web/next/src/app/error.tsx", () => {
  test("a failed dashboard or console gate gets the site navbar, as the not-found page has, since no layout above it renders one", () => {
    expect(source).toContain("<Navbar />")
  })
})

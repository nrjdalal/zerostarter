import { describe, expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const file = Bun.file(fromRoot("web/next/src/app/(console)/not-found.tsx"))

describe("web/next/src/app/(console)/not-found.tsx", () => {
  test("a viewer the console refuses gets the root not-found page, which carries the site navbar", async () => {
    expect(await file.exists()).toBe(true)
    const source = await file.text()
    expect(source).toContain('import RootNotFound from "@/app/not-found"')
    expect(source).toContain("<RootNotFound />")
    expect(source).not.toContain("Navbar")
  })
})

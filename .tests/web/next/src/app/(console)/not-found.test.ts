import { describe, expect, test } from "bun:test"

const file = Bun.file(
  new URL("../../../../../../web/next/src/app/(console)/not-found.tsx", import.meta.url),
)

// The console's layout refuses a viewer below its rung with notFound(), thrown above the console's own not-found, so the console group's not-found answers, outside the shell, where the root layout's Navbar stays hidden for the console's area.
describe("web/next/src/app/(console)/not-found.tsx", () => {
  test("a viewer the console refuses gets the root not-found page with the site navbar", async () => {
    expect(await file.exists()).toBe(true)
    const source = await file.text()
    expect(source).toContain('import RootNotFound from "@/app/not-found"')
    expect(source).toContain("<SiteNavbar />")
    expect(source).toContain("<RootNotFound />")
  })
})

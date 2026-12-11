import { describe, expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../../web/next/src/app/(console)/console/layout.tsx", import.meta.url),
).text()

describe("web/next/src/app/(console)/console/layout.tsx", () => {
  test("the gate reads the session under a Suspense whose fallback is the shared shell outline, so a refused or failed read stays in the themed document", () => {
    const layout = source.slice(source.indexOf("const Layout = "), source.indexOf("const Gate = "))
    expect(layout).toContain(
      '<Suspense fallback={<SidebarShellSkeleton badge="Console" homeHref="/console" />}>',
    )
    expect(layout).toContain("<Gate>{children}</Gate>")
    expect(layout).not.toContain("assertConsoleAccess")
    expect(source.slice(source.indexOf("const Gate = "))).toContain("await assertConsoleAccess()")
  })
})

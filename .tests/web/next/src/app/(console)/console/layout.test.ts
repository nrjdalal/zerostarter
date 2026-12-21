import { describe, expect, test } from "bun:test"

import { fromRoot } from "../../../../../../root"

const source = await Bun.file(fromRoot("web/next/src/app/(console)/console/layout.tsx")).text()

describe("web/next/src/app/(console)/console/layout.tsx", () => {
  test("the gate reads the session under a Suspense with a null fallback, as the dashboard's does, so a refused or failed read stays in the themed document", () => {
    const layout = source.slice(source.indexOf("const Layout = "), source.indexOf("const Gate = "))
    expect(layout).toContain("<Suspense fallback={null}>")
    expect(layout).toContain("<Gate>{children}</Gate>")
    expect(layout).not.toContain("assertConsoleAccess")
    expect(source.slice(source.indexOf("const Gate = "))).toContain("await assertConsoleAccess()")
  })
})

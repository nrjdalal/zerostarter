import { expect, test } from "bun:test"

import { fromRoot } from "../../../../root"

test("the docs, blog and console docs layouts share ContentLayout's fumadocs chrome", async () => {
  for (const layout of [
    "app/(console)/console/docs/layout.tsx",
    "app/(content)/blog/layout.tsx",
    "app/(content)/docs/layout.tsx",
  ]) {
    const source = await Bun.file(fromRoot("web/next/src", layout)).text()
    expect(source).toContain("<ContentLayout")
    expect(source).not.toContain("fumadocs-ui/")
  }
})

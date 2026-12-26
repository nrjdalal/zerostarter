import { expect, test } from "bun:test"
import { createRequire } from "node:module"

import { fromRoot } from "../../../../root"

const read = (path: string) => Bun.file(fromRoot("web/next/src", path)).text()

test("the docs, blog and console docs layouts share ContentLayout's fumadocs chrome", async () => {
  for (const layout of [
    "app/(console)/console/docs/layout.tsx",
    "app/(content)/blog/layout.tsx",
    "app/(content)/docs/layout.tsx",
  ]) {
    const source = await read(layout)
    expect(source).toContain("<ContentLayout")
    expect(source).not.toContain("fumadocs-ui/")
  }
  expect(await read("lib/fumadocs.tsx")).toContain("export const ContentLayout")
})

test("the previous and next links get their own descriptions, since the layout's tree holds none", async () => {
  const source = await read("lib/fumadocs.tsx")
  expect(source).toContain("tree={leanTree(source.tree())}")
  expect(source).toContain("items: findNeighbour(cs.tree(), page.url)")
})

test("the docs table of contents is a navigation landmark, which fumadocs-ui gives it from 16.20.5", async () => {
  const web = createRequire(fromRoot("web/next/package.json"))
  const toc = await Bun.file(web.resolve("fumadocs-ui/layouts/docs/page/slots/toc")).text()
  expect(toc).toMatch(/id: "nd-toc",\s*role: "navigation"/)
})

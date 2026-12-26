import { expect, test } from "bun:test"

import { fromRoot } from "../../../../root"

test("a docs page has its copy button", async () => {
  const source = await Bun.file(fromRoot("web/next/src/lib/fumadocs.tsx")).text()
  expect(source).toContain("<CopyAsMarkdown url={page.url} />")
})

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

test("the previous and next links get their own descriptions, since the layout's tree holds none", async () => {
  const source = await Bun.file(fromRoot("web/next/src/lib/fumadocs.tsx")).text()
  expect(source).toContain("tree={leanTree(source.tree())}")
  expect(source).toContain("items: findNeighbour(cs.tree(), page.url)")
})

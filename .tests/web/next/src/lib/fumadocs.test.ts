import { expect, test } from "bun:test"
import { createRequire } from "node:module"

const WEB = new URL("../../../../../web/next/src/", import.meta.url)
const read = (path: string) => Bun.file(new URL(path, WEB)).text()

test("the docs, blog and console docs layouts share ContentLayout's fumadocs chrome", async () => {
  for (const layout of [
    "app/(console)/console/docs/layout.tsx",
    "app/(content)/blog/layout.tsx",
    "app/(content)/docs/layout.tsx",
  ]) {
    const source = await read(layout)
    expect(source).toContain("<ContentLayout ")
    expect(source).not.toContain("fumadocs-ui/")
  }
  expect(await read("lib/fumadocs.tsx")).toContain("export const ContentLayout")
})

test("the docs table of contents is a navigation landmark, which fumadocs-ui gives it from 16.20.5", async () => {
  const web = createRequire(new URL("../../../../../web/next/package.json", import.meta.url))
  const toc = await Bun.file(web.resolve("fumadocs-ui/layouts/docs/page/slots/toc")).text()
  expect(toc).toContain('id: "nd-toc",\n\t\trole: "navigation"')
})

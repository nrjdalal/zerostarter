import { expect, test } from "bun:test"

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

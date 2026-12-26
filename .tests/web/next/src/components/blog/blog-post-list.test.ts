import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

test("a blog with no posts says so", async () => {
  const source = await Bun.file(fromRoot("web/next/src/components/blog/blog-post-list.tsx")).text()
  expect(source).toMatch(/posts\.length === 0[\s\S]*?<EmptyTitle>\w/)
})

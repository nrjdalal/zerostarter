import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const source = await Bun.file(fromRoot("web/next/src/components/blog/blog-post-list.tsx")).text()

test("the empty blog's title ends with no full stop, as every other EmptyTitle", () => {
  expect(source).toContain("<EmptyTitle>No posts published yet</EmptyTitle>")
})

import { expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/components/blog/blog-post-list.tsx", import.meta.url),
).text()

test("the empty blog's title ends with no full stop, as every other EmptyTitle", () => {
  expect(source).toContain("<EmptyTitle>No posts published yet</EmptyTitle>")
})

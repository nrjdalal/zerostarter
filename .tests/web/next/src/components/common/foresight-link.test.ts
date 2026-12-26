import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

test("a ForesightLink is a link to its page", async () => {
  const source = await Bun.file(
    fromRoot("web/next/src/components/common/foresight-link.tsx"),
  ).text()
  expect(source).toMatch(/<Link\s+\{\.\.\.props\}\s+href=\{href\}/)
})

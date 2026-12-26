import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

test("the code window has a button that copies its code", async () => {
  const source = await Bun.file(
    fromRoot("web/next/src/components/marketing/code-window.tsx"),
  ).text()
  expect(source).toContain("<CopyButton value={code}")
})

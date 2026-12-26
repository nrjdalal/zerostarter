import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

test("the code window copies through CopyButton", async () => {
  const source = await Bun.file(
    fromRoot("web/next/src/components/marketing/code-window.tsx"),
  ).text()
  expect(source).toContain('from "@/components/common/copy-button"')
  expect(source).toContain("<CopyButton")
})

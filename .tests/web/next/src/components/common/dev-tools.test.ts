import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

test("the devtools open from their button", async () => {
  const source = await Bun.file(fromRoot("web/next/src/components/common/dev-tools.tsx")).text()
  expect(source).toContain("onClick={() => setExpandDevtools(!expandDevtools)}")
})

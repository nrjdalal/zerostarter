import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const source = await Bun.file(fromRoot("web/next/src/components/common/dev-tools.tsx")).text()

test("the devtools toggle is a ghost icon Button, not a raw button", () => {
  expect(source).not.toContain("<button")
  expect(source).toMatch(/<Button\s+variant="ghost"\s+size="icon"/)
  expect(source).not.toMatch(/<RiCodeLine className=/)
})

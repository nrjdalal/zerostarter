import { expect, test } from "bun:test"

const source = await Bun.file(
  new URL("../../../../../../web/next/src/components/common/dev-tools.tsx", import.meta.url),
).text()

test("the devtools toggle is a ghost icon Button, not a raw button", () => {
  expect(source).not.toContain("<button")
  expect(source).toMatch(/<Button\s+variant="ghost"\s+size="icon"/)
  expect(source).not.toMatch(/<RiCodeLine className=/)
})

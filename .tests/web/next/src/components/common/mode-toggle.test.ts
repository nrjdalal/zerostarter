import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

const source = await Bun.file(fromRoot("web/next/src/components/common/mode-toggle.tsx")).text()

test("the mode toggle takes the icon size", () => {
  expect(source).toContain('size="icon"')
})

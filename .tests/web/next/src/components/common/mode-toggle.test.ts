import { expect, test } from "bun:test"

import { fromRoot } from "../../../../../root"

test("the theme changes from its button", async () => {
  const source = await Bun.file(fromRoot("web/next/src/components/common/mode-toggle.tsx")).text()
  expect(source).toMatch(/<Button\s+onClick=\{smartToggle\}/)
})

import { expect, test } from "bun:test"
import { existsSync } from "node:fs"

import { fromRoot, root } from "./root"

test("root is the repository root", () => {
  expect(existsSync(fromRoot("package.json"))).toBe(true)
  expect(existsSync(fromRoot("bun.lock"))).toBe(true)
  expect(existsSync(fromRoot(".tests", "root.ts"))).toBe(true)
})

test("fromRoot joins parts onto the root", () => {
  expect(fromRoot()).toBe(root)
  expect(fromRoot("api", "hono")).toBe(`${root}/api/hono`)
})

import { expect, test } from "bun:test"

test("a trial that fails on purpose", () => {
  expect(1).toBe(2)
})

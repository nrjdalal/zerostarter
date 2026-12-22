import { expect, test } from "bun:test"

import { FEATURES } from "../../../packages/config/src/features"

const keys = FEATURES.map((f) => f.key).sort()

test("the features table is non-empty and A to Z by key", () => {
  expect(keys.length).toBeGreaterThan(0)
  expect(FEATURES.map((f) => f.key)).toEqual(keys)
})

import { expect, test } from "bun:test"

import { FEATURE_DEFS } from "../../../packages/cli/bin/commands/init"
import { DEFAULT_FEATURES, siteTemplate } from "../../../packages/cli/src/templates"
import { FEATURES } from "../../../packages/config/src/features"

const keys = FEATURES.map((f) => f.key).sort()

test("the features table is non-empty and A to Z by key", () => {
  expect(keys.length).toBeGreaterThan(0)
  expect(FEATURES.map((f) => f.key)).toEqual(keys)
})

test("CLI DEFAULT_FEATURES and FEATURE_DEFS cover exactly the table's keys", () => {
  expect(Object.keys(DEFAULT_FEATURES).sort()).toEqual(keys)
  expect(FEATURE_DEFS.map((f) => String(f.value)).sort()).toEqual(keys)
})

test("siteTemplate emits every feature key and types the block by the table", () => {
  const out = siteTemplate({ name: "acme" })
  for (const key of keys) expect(out).toContain(`${key}:`)
  expect(out).toContain("Record<FeatureKey, boolean>")
})

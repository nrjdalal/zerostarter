import { expect, test } from "bun:test"

import { autoWidthUnits, measureLabelPx } from "../../../../../web/next/src/lib/data-table-layout"

// WHY: these widths are DM Sans's own, so the file stays in the starter, where no owner's font can turn it red.

test("sums the per-character advances of the generated metrics", () => {
  // WHY: the generator asserts these against real font shaping, so a drift here means the consumer drifted, not the data.
  expect(measureLabelPx("Name")).toBeCloseTo(38.44, 1)
  expect(measureLabelPx("Joined")).toBeCloseTo(44.31, 1)
})

test("applies kerning, so a pair is not the sum of its parts", () => {
  const pair = measureLabelPx("Ta")
  expect(pair).not.toBeCloseTo(measureLabelPx("T") + measureLabelPx("a"), 2)
})

test("reproduces the widths the console users table renders", () => {
  expect(autoWidthUnits("Name", 30)).toBe(42)
  expect(autoWidthUnits("Email", 33)).toBe(42)
  expect(autoWidthUnits("Role", 10)).toBe(18)
  expect(autoWidthUnits("Status", 31)).toBe(42)
  // WHY: the cell keeps 8 px free on each side.
  expect(measureLabelPx("Goes 30 Nov 28, 20:08") + 16).toBeLessThan(42 * 4)
  expect(autoWidthUnits("Joined", 18)).toBe(30)
})

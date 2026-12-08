import { describe, expect, test } from "bun:test"

import { opensCalculator } from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/params"

describe("opensCalculator", () => {
  test("a bare link shows the grid", () => {
    expect(opensCalculator(new URLSearchParams(""))).toBe(false)
    expect(opensCalculator(new URLSearchParams("utm_source=x"))).toBe(false)
  })

  test("a type, or any calculator setting, opens the calculator", () => {
    expect(opensCalculator(new URLSearchParams("type=stay"))).toBe(true)
    expect(
      opensCalculator(
        new URLSearchParams("mode=exclusive&amount=2447.165&nights=4&cut=15.5&tds=noPan"),
      ),
    ).toBe(true)
  })
})

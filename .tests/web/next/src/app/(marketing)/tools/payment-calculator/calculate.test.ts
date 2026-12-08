import { describe, expect, test } from "bun:test"

import type { Scenario } from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/calculate"
import {
  calculate,
  normalizeMix,
  taxModes,
} from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/calculate"
import { gateways } from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/rates"

const [cashfree, razorpay] = gateways

const base: Scenario = {
  amount: 10_000,
  cut: 10,
  guestFee: false,
  hostGst: false,
  mix: { card: 0, foreign: 0, upi: 100 },
  mode: "included",
  nights: 2,
  split: true,
}

const paise = (rupees: number) => Math.round(rupees * 100)

describe("calculate matches the source deck's checked results to the paisa", () => {
  const rows: {
    cashfree: number
    government: number
    guestPays: number
    hostGets: number
    name: string
    razorpay: number
    scenario: Scenario
  }[] = [
    {
      cashfree: 746.3,
      government: 0,
      guestPays: 10_000,
      hostGets: 9000,
      name: "before taxes, ₹10,000, UPI, 10% cut",
      razorpay: 737.45,
      scenario: { ...base, mode: "before" },
    },
    {
      cashfree: 527.25,
      government: 647.62,
      guestPays: 10_000,
      hostGets: 8571.43,
      name: "tax included, ₹10,000, 2 nights, UPI, 10% cut, host unregistered",
      razorpay: 519.66,
      scenario: base,
    },
    {
      cashfree: 788.68,
      government: 1754.23,
      guestPays: 10_000,
      hostGets: 7203.39,
      name: "tax included, ₹10,000, 1 night, card, 15% cut, host registered",
      razorpay: 785.13,
      scenario: {
        ...base,
        cut: 15,
        hostGst: true,
        mix: { card: 100, foreign: 0, upi: 0 },
        nights: 1,
      },
    },
    {
      cashfree: 1038.65,
      government: 770,
      guestPays: 11_090,
      hostGets: 9000,
      name: "tax on top, ₹10,000, 2 nights, UPI, 10% cut, 5% guest fee, host registered",
      razorpay: 1031.73,
      scenario: { ...base, guestFee: true, hostGst: true, mode: "on-top" },
    },
    {
      cashfree: -560.36,
      government: 3672,
      guestPays: 23_600,
      hostGets: 19_600,
      name: "tax on top, ₹20,000, 1 night, foreign card, 2% cut",
      razorpay: -565.26,
      scenario: {
        ...base,
        amount: 20_000,
        cut: 2,
        mix: { card: 0, foreign: 100, upi: 0 },
        mode: "on-top",
        nights: 1,
      },
    },
  ]

  for (const row of rows) {
    test(row.name, () => {
      for (const [gateway, platformKeeps] of [
        [cashfree, row.cashfree],
        [razorpay, row.razorpay],
      ] as const) {
        const result = calculate(gateway, row.scenario)
        expect(result.guestPays).toBe(row.guestPays)
        expect(result.hostGets).toBe(row.hostGets)
        expect(result.government).toBe(row.government)
        expect(result.platformKeeps).toBe(platformKeeps)
      }
    })
  }

  test("the gateway totals behind those rows", () => {
    expect(calculate(cashfree, rows[0].scenario).gatewayFee).toBe(253.7)
    expect(calculate(razorpay, rows[0].scenario).gatewayFee).toBe(262.55)
    expect(calculate(cashfree, rows[3].scenario).gatewayFee).toBe(281.35)
    expect(calculate(cashfree, rows[4].scenario).gatewayFee).toBe(888.36)
    expect(calculate(razorpay, rows[4].scenario).gatewayFee).toBe(893.26)
  })

  test("the registered host has TCS and TDS held back", () => {
    const result = calculate(cashfree, rows[2].scenario)
    expect(result.tcs).toBe(42.37)
    expect(result.tds).toBe(8.47)
    expect(result.stayGstPaidBy).toBe("host")
  })

  test("before taxes holds no GST, TCS or TDS", () => {
    const result = calculate(cashfree, { ...rows[0].scenario, guestFee: true, hostGst: true })
    expect([result.government, result.tcs, result.tds, result.guestFeeAmount]).toEqual([0, 0, 0, 0])
  })
})

describe("calculate", () => {
  test("no TCS when the host is not GST-registered, and the platform pays the stay GST", () => {
    const result = calculate(cashfree, base)
    expect(result.tcs).toBe(0)
    expect(result.tds).toBe(9.52)
    expect(result.stayGstPaidBy).toBe("platform")
  })

  test("the stay GST band turns from 5% to 18% above ₹7,500 a night", () => {
    const onTop = { ...base, mode: "on-top" as const, nights: 1 }
    expect(calculate(cashfree, { ...onTop, amount: 7500 }).stayGstPercent).toBe(5)
    expect(calculate(cashfree, { ...onTop, amount: 7500.01 }).stayGstPercent).toBe(18)
    expect(calculate(cashfree, { ...onTop, amount: 15_000, nights: 2 }).stayGstPercent).toBe(5)
    expect(calculate(cashfree, { ...onTop, amount: 9000, mode: "before" }).stayGstPercent).toBe(0)
    const included = { ...base, nights: 1 }
    expect(calculate(cashfree, { ...included, amount: 7875 }).stayGstPercent).toBe(5)
    expect(calculate(cashfree, { ...included, amount: 7875.01 }).stayGstPercent).toBe(18)
  })

  test("the guest service fee counts only with tax on top", () => {
    expect(calculate(cashfree, { ...base, guestFee: true }).guestFeeAmount).toBe(0)
    expect(calculate(cashfree, { ...base, guestFee: true, mode: "on-top" }).guestFeeAmount).toBe(
      500,
    )
  })

  test("Route cannot split a foreign card payment", () => {
    const foreign = { ...base, mix: { card: 0, foreign: 10, upi: 90 } }
    expect(calculate(razorpay, foreign).splitBlocked).toBe(true)
    expect(calculate(cashfree, foreign).splitBlocked).toBe(false)
    expect(calculate(razorpay, { ...foreign, split: false }).splitBlocked).toBe(false)
  })

  test("with split off there is no split fee", () => {
    const result = calculate(cashfree, { ...base, split: false })
    expect(result.splitFee).toBe(0)
    expect(result.gatewayFee).toBe(230.1)
  })

  test("a negative or unreadable amount counts as ₹0, and nights as at least 1", () => {
    expect(calculate(cashfree, { ...base, amount: -5 }).guestPays).toBe(0)
    expect(calculate(cashfree, { ...base, amount: Number.NaN }).guestPays).toBe(0)
    expect(calculate(cashfree, { ...base, nights: 0 })).toEqual(
      calculate(cashfree, { ...base, nights: 1 }),
    )
  })

  const amounts = [0, 0.01, 1, 99.99, 7500, 7500.01, 7875, 7875.01, 8850, 9999.99, 10_000, 1e7]
  const mixes = [
    { card: 0, foreign: 0, upi: 100 },
    { card: 33, foreign: 33, upi: 34 },
    { card: 0, foreign: 100, upi: 0 },
  ]

  for (const mode of taxModes) {
    test(`Guest pays = Host gets + Platform keeps + Government gets + gateway fee, ${mode}`, () => {
      for (const gateway of gateways)
        for (const amount of amounts)
          for (const mix of mixes)
            for (const cut of [0, 15, 100])
              for (const nights of [1, 3])
                for (const flags of [0, 1, 2, 3, 4, 5, 6, 7]) {
                  const scenario: Scenario = {
                    amount,
                    cut,
                    guestFee: (flags & 1) === 1,
                    hostGst: (flags & 2) === 2,
                    mix,
                    mode,
                    nights,
                    split: (flags & 4) === 4,
                  }
                  const r = calculate(gateway, scenario)
                  const sum =
                    paise(r.hostGets) +
                    paise(r.platformKeeps) +
                    paise(r.government) +
                    paise(r.gatewayFee)
                  expect({ scenario, sum }).toEqual({ scenario, sum: paise(r.guestPays) })
                  if (mode !== "on-top") expect(paise(r.guestPays)).toBe(paise(amount))
                }
    })
  }
})

describe("normalizeMix", () => {
  test("always sums to 100", () => {
    expect(normalizeMix(70, 20)).toEqual({ card: 20, foreign: 10, upi: 70 })
    expect(normalizeMix(90, 50)).toEqual({ card: 10, foreign: 0, upi: 90 })
    expect(normalizeMix(-10, 200)).toEqual({ card: 100, foreign: 0, upi: 0 })
    expect(normalizeMix(Number.NaN, Number.NaN)).toEqual({ card: 0, foreign: 0, upi: 100 })
  })
})

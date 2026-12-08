import { describe, expect, test } from "bun:test"

import type { Scenario } from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/calculate"
import {
  calculate,
  gstRate,
  normalizeMix,
  taxModes,
} from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/calculate"
import { gateways } from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/rates"

const [cashfree, razorpay] = gateways

const base: Scenario = {
  amount: 10_000,
  cut: 10,
  guestFee: false,
  hostGst: true,
  mix: { card: 0, foreign: 0, upi: 100 },
  mode: "inclusive",
  nights: 1,
  split: true,
}

const paise = (rupees: number) => Math.round(rupees * 100)

const sums = (r: ReturnType<typeof calculate>) =>
  paise(r.hostGets) + paise(r.platformKeeps) + paise(r.government) + paise(r.gatewayFee)

describe("calculate matches the hand-checked ₹10,000 night on Cashfree", () => {
  test("inclusive", () => {
    const r = calculate(cashfree, base)
    expect(r.stayGstPercent).toBe(18)
    expect(r.stayValue).toBe(8474.58)
    expect(r.stayGst).toBe(1525.42)
    expect(r.hostGets).toBe(7627.12)
    expect(r.commissionGst).toBe(152.54)
    expect(r.government).toBe(1677.96)
    expect(r.gatewayFee).toBe(253.7)
    expect(r.platformKeeps).toBe(441.22)
    expect(r.guestPays).toBe(10_000)
    expect(sums(r)).toBe(paise(10_000))
  })

  test("exclusive", () => {
    const r = calculate(cashfree, { ...base, mode: "exclusive" })
    expect(r.guestPays).toBe(11_800)
    expect(r.stayGst).toBe(1800)
    expect(r.hostGets).toBe(9000)
    expect(r.commissionGst).toBe(180)
    expect(r.government).toBe(1980)
    expect(r.methodFee).toBe(271.52)
    expect(r.splitFee).toBe(27.85)
    expect(r.gatewayFee).toBe(299.37)
    expect(r.platformKeeps).toBe(520.63)
    expect(sums(r)).toBe(paise(11_800))
  })
})

describe("calculate matches the source deck's one-night rows to the paisa", () => {
  test("inclusive, ₹10,000, card, 15% cut, host registered", () => {
    const scenario: Scenario = { ...base, cut: 15, mix: { card: 100, foreign: 0, upi: 0 } }
    for (const [gateway, keeps] of [
      [cashfree, 788.68],
      [razorpay, 785.13],
    ] as const) {
      const r = calculate(gateway, scenario)
      expect([r.hostGets, r.government, r.platformKeeps]).toEqual([7203.39, 1754.23, keeps])
    }
    const r = calculate(cashfree, scenario)
    expect([r.tcs, r.tds, r.stayGstPaidBy]).toEqual([42.37, 8.47, "host"])
  })

  test("exclusive, ₹20,000, foreign card, 2% cut, host unregistered", () => {
    const scenario: Scenario = {
      ...base,
      amount: 20_000,
      cut: 2,
      hostGst: false,
      mix: { card: 0, foreign: 100, upi: 0 },
      mode: "exclusive",
    }
    for (const [gateway, fee, keeps] of [
      [cashfree, 888.36, -560.36],
      [razorpay, 893.26, -565.26],
    ] as const) {
      const r = calculate(gateway, scenario)
      expect([r.guestPays, r.hostGets, r.government]).toEqual([23_600, 19_600, 3672])
      expect([r.gatewayFee, r.platformKeeps]).toEqual([fee, keeps])
    }
  })
})

describe("calculate matches a real booking, exclusive, 4 nights", () => {
  const booking: Scenario = { ...base, hostGst: false, mode: "exclusive", nights: 4 }

  test("at the unrounded ₹2,447.165 a night, to the paisa", () => {
    const r = calculate(cashfree, { ...booking, amount: 2447.165 })
    expect([r.stayGstPercent, r.stayValue, r.stayGst, r.guestPays]).toEqual([
      5, 9788.66, 489.44, 10_278.1,
    ])
  })

  test("at the shown ₹2,447.17 a night, the stay is ₹9,788.68 and the GST the same", () => {
    const r = calculate(cashfree, { ...booking, amount: 2447.17 })
    expect([r.stayValue, r.stayGst, r.guestPays]).toEqual([9788.68, 489.44, 10_278.12])
  })
})

describe("calculate meets the source deck's 2-night rows at ₹5,000 a night", () => {
  test("exclusive, UPI, 10% cut, 5% guest fee, host registered, to the paisa", () => {
    const scenario: Scenario = {
      ...base,
      amount: 5000,
      guestFee: true,
      mode: "exclusive",
      nights: 2,
    }
    for (const [gateway, keeps] of [
      [cashfree, 1038.65],
      [razorpay, 1031.73],
    ] as const) {
      const r = calculate(gateway, scenario)
      expect([r.guestPays, r.hostGets, r.government, r.platformKeeps]).toEqual([
        11_090,
        9000,
        770,
        keeps,
      ])
    }
  })

  test("inclusive, UPI, 10% cut, host unregistered: one paisa more GST than the deck", () => {
    const scenario: Scenario = { ...base, amount: 5000, hostGst: false, nights: 2 }
    const r = calculate(cashfree, scenario)
    expect([r.hostGets, r.stayGst, r.government, r.platformKeeps]).toEqual([
      8571.43, 476.2, 647.63, 527.24,
    ])
    expect(calculate(razorpay, scenario).platformKeeps).toBe(519.65)
  })
})

describe("calculate", () => {
  test("the nights multiply the stay, and the band reads one night", () => {
    const r = calculate(cashfree, { ...base, nights: 2 })
    expect([r.guestPays, r.stayGst, r.stayGstPercent]).toEqual([20_000, 3050.84, 18])
    const low = calculate(cashfree, { ...base, amount: 7500, mode: "exclusive", nights: 4 })
    expect([low.stayGstPercent, low.stayValue, low.stayGst]).toEqual([5, 30_000, 1500])
  })

  test("nights below 1 or unreadable count as 1", () => {
    for (const nights of [0, -2, Number.NaN])
      expect(calculate(cashfree, { ...base, nights }).guestPays).toBe(10_000)
  })

  test("Route charges on the host's share, Easy Split on the full payment", () => {
    expect(calculate(razorpay, base).splitFee).toBe(22.5)
    expect(calculate(cashfree, base).splitFee).toBe(23.6)
  })

  test("no TCS when the host is not GST-registered, and the platform pays the stay GST", () => {
    const r = calculate(cashfree, { ...base, hostGst: false })
    expect(r.tcs).toBe(0)
    expect(r.tds).toBe(8.47)
    expect(r.stayGstPaidBy).toBe("platform")
  })

  test("the stay GST band turns from 5% to 18% above ₹7,500 before tax", () => {
    const exclusive = { ...base, mode: "exclusive" as const }
    expect(calculate(cashfree, { ...exclusive, amount: 7500 }).stayGstPercent).toBe(5)
    expect(calculate(cashfree, { ...exclusive, amount: 7500.01 }).stayGstPercent).toBe(18)
    expect(calculate(cashfree, { ...base, amount: 7875 }).stayGstPercent).toBe(5)
    expect(calculate(cashfree, { ...base, amount: 7875.01 }).stayGstPercent).toBe(18)
    const gapTop = calculate(cashfree, { ...base, amount: 8850 })
    expect([gapTop.stayGstPercent, gapTop.stayValue]).toEqual([18, 7500])
  })

  test("the guest service fee counts only when exclusive", () => {
    expect(calculate(cashfree, { ...base, guestFee: true }).guestFeeAmount).toBe(0)
    const r = calculate(cashfree, { ...base, amount: 5000, guestFee: true, mode: "exclusive" })
    expect([r.guestFeeAmount, r.guestFeeGst, r.guestPays]).toEqual([250, 45, 5545])
  })

  test("Route cannot split a foreign card payment", () => {
    const foreign = { ...base, mix: { card: 0, foreign: 10, upi: 90 } }
    expect(calculate(razorpay, foreign).splitBlocked).toBe(true)
    expect(calculate(cashfree, foreign).splitBlocked).toBe(false)
    expect(calculate(razorpay, { ...foreign, split: false }).splitBlocked).toBe(false)
  })

  test("with split off there is no split fee", () => {
    const r = calculate(cashfree, { ...base, split: false })
    expect(r.splitFee).toBe(0)
    expect(r.gatewayFee).toBe(230.1)
  })

  test("a negative or unreadable amount counts as ₹0", () => {
    expect(calculate(cashfree, { ...base, amount: -5 }).guestPays).toBe(0)
    expect(calculate(cashfree, { ...base, amount: Number.NaN }).guestPays).toBe(0)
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
              for (const nights of [1, 4])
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
                  expect({ scenario, sum: sums(r) }).toEqual({ scenario, sum: paise(r.guestPays) })
                  if (mode === "inclusive")
                    expect(paise(r.guestPays)).toBe(Math.round(amount * nights * 100))
                }
    })
  }
})

describe("gstRate", () => {
  test("reads the stay GST band from one night's amount", () => {
    expect(gstRate({ amount: 7500, mode: "exclusive" })).toBe(5)
    expect(gstRate({ amount: 7500.01, mode: "exclusive" })).toBe(18)
    expect(gstRate({ amount: 7875, mode: "inclusive" })).toBe(5)
    expect(gstRate({ amount: 7875.01, mode: "inclusive" })).toBe(18)
  })
})

describe("normalizeMix", () => {
  test("always sums to 100", () => {
    expect(normalizeMix(70, 20)).toEqual({ card: 20, foreign: 10, upi: 70 })
    expect(normalizeMix(90, 50)).toEqual({ card: 10, foreign: 0, upi: 90 })
    expect(normalizeMix(-10, 200)).toEqual({ card: 100, foreign: 0, upi: 0 })
    expect(normalizeMix(Number.NaN, Number.NaN)).toEqual({ card: 0, foreign: 0, upi: 100 })
  })
})

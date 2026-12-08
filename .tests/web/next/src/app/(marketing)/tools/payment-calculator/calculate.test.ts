import { describe, expect, test } from "bun:test"

import type { Scenario } from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/calculate"
import {
  calculate,
  commissionGstModes,
  costSplit,
  gstRate,
  keepOf,
  normalizeMix,
  parseAmount,
  partsOf,
  rateGap,
  shareKeys,
  sharesOf,
  solvePrice,
  taxModes,
} from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/calculate"
import {
  gateways,
  kinds,
  rules,
} from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/rates"
import { register } from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/register"

const [cashfree, razorpay] = gateways

const base: Scenario = {
  amount: 10_000,
  commissionGst: "inside",
  cut: 10,
  extra: 0,
  guestFee: false,
  hostLiable: true,
  hostRegistered: true,
  kind: "stay",
  mix: { card: 0, foreign: 0, upi: 100 },
  mode: "inclusive",
  nights: 1,
  split: true,
  tds: "pan",
  units: 1,
}

const paise = (rupees: number) => Math.round(rupees * 100)

const sums = (r: ReturnType<typeof calculate>) =>
  paise(r.hostGets) + paise(r.platformKeeps) + paise(r.government) + paise(r.gatewayFee)

describe("a real booking, exclusive, 4 nights, host not liable, no PAN, 15.5% host fee", () => {
  const booking: Scenario = {
    ...base,
    cut: 15.5,
    hostLiable: false,
    hostRegistered: false,
    mode: "exclusive",
    nights: 4,
    tds: "noPan",
  }

  test("at the unrounded ₹2,447.165 a night, both sides close to the paisa", () => {
    const r = calculate(cashfree, { ...booking, amount: 2447.165 })
    expect([r.supplyGstPercent, r.supplyValue, r.supplyGst, r.guestPays]).toEqual([
      5, 9788.66, 489.44, 10_278.1,
    ])
    expect([r.supplyGstPaidBy, r.tcs]).toEqual(["platform", 0])
    expect([r.commission, r.commissionGst, r.hostGets, r.tds, r.hostPayout]).toEqual([
      1517.24, 231.44, 8271.42, 489.43, 7781.99,
    ])
  })

  test("at the shown ₹2,447.17 a night, the stay is ₹9,788.68 and the GST the same", () => {
    const r = calculate(cashfree, { ...booking, amount: 2447.17 })
    expect([r.supplyValue, r.supplyGst, r.guestPays]).toEqual([9788.68, 489.44, 10_278.12])
  })
})

describe("the ₹10,000 night, UPI, 10% cut, Cashfree with split, host liable, GST inside the cut", () => {
  test("inclusive", () => {
    const r = calculate(cashfree, base)
    expect([r.supplyGstPercent, r.supplyValue, r.supplyGst, r.hostGets]).toEqual([
      18, 8474.58, 1525.42, 7627.12,
    ])
    expect([r.commission, r.commissionGst]).toEqual([847.46, 129.27])
    expect([r.methodFee, r.methodGst, r.splitFee, r.splitGst]).toEqual([195, 35.1, 20, 3.6])
    expect([r.gatewayFee, r.gatewayGst, r.creditUsed, r.unusedCredit]).toEqual([215, 38.7, 38.7, 0])
    expect([r.government, r.platformKeeps]).toEqual([1654.69, 503.19])
    expect(sums(r)).toBe(paise(10_000))
  })

  test("exclusive", () => {
    const r = calculate(cashfree, { ...base, mode: "exclusive" })
    expect([r.guestPays, r.supplyGst, r.hostGets, r.commissionGst]).toEqual([
      11_800, 1800, 9000, 152.54,
    ])
    expect([r.methodFee, r.methodGst, r.splitFee, r.splitGst]).toEqual([230.1, 41.42, 23.6, 4.25])
    expect([r.gatewayFee, r.government, r.platformKeeps]).toEqual([253.7, 1952.54, 593.76])
    expect(sums(r)).toBe(paise(11_800))
  })
})

describe("the GST pack's nine differences", () => {
  test("1. the band reads one room per night: two rooms at ₹5,000 stay at 5%", () => {
    const r = calculate(cashfree, { ...base, amount: 5000, mode: "exclusive", units: 2 })
    expect([r.supplyGstPercent, r.supplyValue, r.supplyGst]).toEqual([5, 10_000, 500])
    const extra = calculate(cashfree, { ...base, amount: 7000, extra: 600, mode: "exclusive" })
    expect([extra.supplyGstPercent, extra.supplyValue]).toEqual([18, 7600])
  })

  test("2. inclusive solves the band for both rates", () => {
    expect(gstRate({ amount: 7875, kind: "stay", mode: "inclusive" })).toBe(5)
    expect(gstRate({ amount: 7875.01, kind: "stay", mode: "inclusive" })).toBe(18)
    const gapTop = calculate(cashfree, { ...base, amount: 8850 })
    expect([gapTop.supplyGstPercent, gapTop.supplyValue]).toEqual([18, 7500])
    expect(gstRate({ amount: 7500, kind: "stay", mode: "exclusive" })).toBe(5)
    expect(gstRate({ amount: 7500.01, kind: "stay", mode: "exclusive" })).toBe(18)
  })

  test("3. experiences carry their own rates", () => {
    const rate = (kind: Scenario["kind"], amount: number) =>
      gstRate({ amount, kind, mode: "exclusive" })
    expect(rate("tour-package", 20_000)).toBe(5)
    expect(rate("tour", 2000)).toBe(18)
    expect(rate("wellness", 3000)).toBe(5)
    expect([rate("event", 500), rate("event", 500.01)]).toEqual([0, 18])
    expect(rate("museum", 900)).toBe(0)
    expect([rate("cinema", 100), rate("cinema", 100.01)]).toEqual([5, 18])
    expect(rate("casino", 5000)).toBe(40)
    expect(rate("art-class", 1500)).toBe(0)
    expect(rate("class", 1500)).toBe(18)
    expect([rate("religious-stay", 999.99), rate("religious-stay", 1000)]).toEqual([0, 5])
    expect([rate("cab-5", 800), rate("cab-18", 800)]).toEqual([5, 18])
    const meal = calculate(cashfree, { ...base, amount: 1000, kind: "meal", mode: "exclusive" })
    expect([meal.supplyGstPaidBy, meal.supplyGst, meal.tcs]).toEqual(["platform", 50, 0])
  })

  test("4. liable to register decides a stay's payer; registered decides an experience's", () => {
    const stay = (hostLiable: boolean, hostRegistered: boolean) =>
      calculate(cashfree, { ...base, hostLiable, hostRegistered })
    expect([stay(true, true).supplyGstPaidBy, stay(true, true).tcs]).toEqual(["host", 42.37])
    expect([stay(false, true).supplyGstPaidBy, stay(false, true).tcs]).toEqual(["platform", 0])
    const activity = (hostRegistered: boolean) =>
      calculate(cashfree, {
        ...base,
        amount: 2000,
        hostLiable: false,
        hostRegistered,
        kind: "activity",
        mode: "exclusive",
        units: 2,
      })
    const unregistered = activity(false)
    expect([unregistered.supplyGstPaidBy, unregistered.supplyGst, unregistered.guestPays]).toEqual([
      "nobody",
      0,
      4000,
    ])
    const registered = activity(true)
    expect([registered.supplyGstPaidBy, registered.supplyGst, registered.tcs]).toEqual([
      "host",
      720,
      20,
    ])
  })

  test("4. a registered host takes the cut's GST back as credit only on a supply taxed with ITC", () => {
    expect(calculate(cashfree, base).hostCredit).toBe(true)
    expect(calculate(cashfree, { ...base, amount: 5000 }).hostCredit).toBe(false)
    expect(
      calculate(cashfree, { ...base, hostLiable: false, hostRegistered: false }).hostCredit,
    ).toBe(false)
    const activity = { ...base, hostLiable: false, kind: "activity" as const }
    expect(calculate(cashfree, activity).hostCredit).toBe(true)
    expect(calculate(cashfree, { ...activity, kind: "wellness" }).hostCredit).toBe(false)
  })

  test("5. TDS is 0.1% with PAN, nil for a small individual, 5% without PAN", () => {
    const tds = (tdsCase: Scenario["tds"]) =>
      calculate(cashfree, { ...base, mode: "exclusive", tds: tdsCase }).tds
    expect([tds("pan"), tds("nil"), tds("noPan")]).toEqual([10, 0, 500])
  })

  test("6. commission GST sits inside the cut or goes on top to the host", () => {
    const onTop = calculate(cashfree, { ...base, commissionGst: "onTop", mode: "exclusive" })
    expect([onTop.commission, onTop.commissionGst, onTop.hostGets]).toEqual([1000, 180, 8820])
    expect([onTop.government, onTop.platformKeeps]).toEqual([1980, 746.3])
  })

  test("7. gateway GST is credit against the platform's own output, with the rest flagged", () => {
    const r = calculate(cashfree, { ...base, cut: 0 })
    expect([r.outputGst, r.gatewayGst, r.creditUsed, r.unusedCredit]).toEqual([0, 38.7, 0, 38.7])
    expect([r.government, r.platformKeeps]).toEqual([1564.12, -253.7])
  })

  test("8. a card payment of ₹2,000 or less carries no GST on its settlement", () => {
    const card = { card: 100, foreign: 0, upi: 0 }
    const small = calculate(cashfree, { ...base, amount: 1500, mix: card, mode: "exclusive" })
    expect([small.guestPays, small.methodFee, small.methodGst]).toEqual([1575, 30.71, 0])
    expect([small.splitGst, small.cardGstExempt]).toEqual([0.57, true])
    const upi = calculate(cashfree, { ...base, amount: 1500, mode: "exclusive" })
    expect([upi.methodGst, upi.cardGstExempt]).toEqual([5.53, false])
  })

  test("9. TDS cites the Income-tax Act, 2025", () => {
    expect(rules.tds.refs).toEqual(["R47"])
    const rows = register.flatMap((group) => group.rows)
    expect(rows.find((row) => row.id === "R47")?.title).toContain("Income-tax Act, 2025 s.393(1)")
  })

  test("every rule cites a row of the source register", () => {
    const ids = new Set(register.flatMap((group) => group.rows.map((row) => row.id)))
    const refs = [
      ...kinds.flatMap((kind) => kind.refs),
      ...rules.feeGst.refs,
      ...rules.tcs.refs,
      ...rules.tds.refs,
    ]
    expect(refs.filter((ref) => !ids.has(ref))).toEqual([])
  })
})

describe("calculate", () => {
  test("Route charges on the host's share, Easy Split on the full payment", () => {
    expect(calculate(razorpay, base).splitFee).toBe(19.07)
    expect(calculate(cashfree, base).splitFee).toBe(20)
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

  test("nights count only for a stay", () => {
    expect(calculate(cashfree, { ...base, nights: 2 }).guestPays).toBe(20_000)
    expect(calculate(cashfree, { ...base, kind: "wellness", nights: 2 }).guestPays).toBe(10_000)
  })

  test("a negative or unreadable amount counts as ₹0, and counts below 1 as 1", () => {
    expect(calculate(cashfree, { ...base, amount: -5 }).guestPays).toBe(0)
    expect(calculate(cashfree, { ...base, amount: Number.NaN }).guestPays).toBe(0)
    for (const count of [0, -2, Number.NaN])
      expect(calculate(cashfree, { ...base, nights: count, units: count }).guestPays).toBe(10_000)
  })

  const amounts = [0.01, 99.99, 500, 1500, 7500, 7875.01, 8850, 10_000, 1e7]
  const mixes = [
    { card: 0, foreign: 0, upi: 100 },
    { card: 33, foreign: 33, upi: 34 },
  ]

  for (const mode of taxModes) {
    test(`Guest pays = Host gets + Platform keeps + Government gets + gateway fee, ${mode}`, () => {
      for (const kind of kinds)
        for (const commissionGst of commissionGstModes)
          for (const gateway of gateways)
            for (const amount of amounts)
              for (const mix of mixes)
                for (const cut of [0, 15])
                  for (const flags of [0, 1, 2, 3, 4, 5, 6, 7]) {
                    const scenario: Scenario = {
                      ...base,
                      amount,
                      commissionGst,
                      cut,
                      guestFee: (flags & 1) === 1,
                      hostLiable: (flags & 2) === 2,
                      hostRegistered: (flags & 4) === 4,
                      kind: kind.id,
                      mix,
                      mode,
                      nights: 3,
                      units: 2,
                    }
                    const r = calculate(gateway, scenario)
                    expect({ scenario, sum: sums(r) }).toEqual({
                      scenario,
                      sum: paise(r.guestPays),
                    })
                  }
    })
  }
})

describe("parseAmount", () => {
  test("reads partly typed text, and empty as nothing", () => {
    expect(parseAmount("")).toBeNull()
    expect(parseAmount(".")).toBeNull()
    expect(parseAmount("abc")).toBeNull()
    expect(parseAmount("1.")).toBe(1)
    expect(parseAmount("0.0")).toBe(0)
    expect(parseAmount("2,447.165")).toBe(2447.165)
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

describe("sharesOf", () => {
  const tenths = (shares: ReturnType<typeof sharesOf>) =>
    shareKeys.reduce((sum, key) => sum + Math.round(shares[key] * 10), 0)

  test("the real booking reads its host's ₹7,781.99 as a share, and the four add up to 100.0%", () => {
    const r = calculate(cashfree, {
      ...base,
      amount: 2447.165,
      cut: 15.5,
      hostLiable: false,
      hostRegistered: false,
      mode: "exclusive",
      nights: 4,
      tds: "noPan",
    })
    expect(r.hostPayout).toBe(7781.99)
    expect(sharesOf(r)).toEqual({
      govt: 11.4,
      host: 75.7,
      payment: 2.5,
      you: 10.4,
    })
    expect(tenths(sharesOf(r))).toBe(1000)
  })

  test("the rounding remainder goes to the largest share", () => {
    const r = calculate(cashfree, base)
    expect(sharesOf(r)).toEqual({
      govt: 16.7,
      host: 75.8,
      payment: 2.5,
      you: 5,
    })
    expect(tenths(sharesOf(r))).toBe(1000)
  })

  test("a loss reads as a negative share, and the four still add up to 100.0%", () => {
    const r = calculate(cashfree, { ...base, cut: 0 })
    expect(r.platformKeeps).toBeLessThan(0)
    expect(sharesOf(r)).toEqual({
      govt: 15.8,
      host: 84.2,
      payment: 2.5,
      you: -2.5,
    })
    expect(tenths(sharesOf(r))).toBe(1000)
  })

  test("every amount and mix adds up to 100.0%", () => {
    for (const amount of [1, 999, 2447.165, 7500, 17_500, 1e6])
      for (const cut of [0, 3, 15.5, 100])
        for (const mode of taxModes) {
          const r = calculate(razorpay, { ...base, amount, cut, mix: normalizeMix(40, 30), mode })
          expect(tenths(sharesOf(r))).toBe(1000)
        }
  })

  test("Payment holds the gateway fee and its GST, and the four parts add up to what the guest pays", () => {
    const paise = (rupees: number) => Math.round(rupees * 100)
    for (const amount of [999, 2447.165, 17_500])
      for (const cut of [0, 15.5]) {
        const r = calculate(razorpay, { ...base, amount, cut, mix: normalizeMix(40, 30) })
        const parts = partsOf(r)
        expect(paise(parts.payment)).toBe(paise(r.gatewayFee) + paise(r.gatewayGst))
        expect(paise(parts.host)).toBe(paise(r.hostPayout))
        expect(paise(parts.you)).toBe(paise(r.platformKeeps))
        expect(shareKeys.reduce((sum, key) => sum + paise(parts[key]), 0)).toBe(paise(r.guestPays))
      }
  })

  test("nothing paid reads as no shares", () => {
    const r = calculate(cashfree, { ...base, amount: 0 })
    expect(sharesOf(r)).toEqual({ govt: 0, host: 0, payment: 0, you: 0 })
  })
})

describe("rateGap", () => {
  const stay = (amount: number) => ({ ...base, amount, hostLiable: false, hostRegistered: false })
  const cases = [
    { amount: 7875, gap: false, rate: 5 },
    { amount: 7875.01, gap: true, rate: 18 },
    { amount: 8500, gap: true, rate: 18 },
    { amount: 8850, gap: true, rate: 18 },
    { amount: 8850.01, gap: false, rate: 18 },
  ]

  for (const { amount, gap, rate } of cases)
    test(`an inclusive ₹${amount} stay ${gap ? "fits no band and takes" : "fits"} ${rate}%, and its four parts add up to it`, () => {
      const scenario = stay(amount)
      const r = calculate(cashfree, scenario)
      expect(rateGap(scenario)).toEqual(
        gap ? { high: 18, highFrom: 8850.01, low: 5, lowTo: 7875 } : null,
      )
      expect([r.supplyGstPercent, r.guestPays]).toEqual([rate, amount])
      expect(sums(r)).toBe(paise(r.guestPays))
    })

  test("an exclusive price reads the value as typed, so it never falls in a gap", () => {
    expect(rateGap({ ...stay(8500), mode: "exclusive" })).toBeNull()
  })

  test("the other band edges have their own gaps", () => {
    expect(rateGap({ ...base, amount: 1000, kind: "religious-stay" })).toEqual({
      high: 5,
      highFrom: 1050,
      low: 0,
      lowTo: 999.99,
    })
    expect(rateGap({ ...base, amount: 1050, kind: "religious-stay" })).toBeNull()
    expect(rateGap({ ...base, amount: 590, kind: "event" })).toEqual({
      high: 18,
      highFrom: 590.01,
      low: 0,
      lowTo: 500,
    })
    expect(rateGap({ ...base, amount: 110, kind: "cinema" })).toEqual({
      high: 18,
      highFrom: 118.01,
      low: 5,
      lowTo: 105,
    })
    expect(rateGap({ ...base, amount: 9000, kind: "wellness" })).toBeNull()
  })
})

describe("solvePrice", () => {
  const booking: Scenario = {
    ...base,
    cut: 15.5,
    hostLiable: false,
    hostRegistered: false,
    mode: "exclusive",
    nights: 4,
    tds: "noPan",
  }
  const stay: Scenario = { ...base, hostLiable: false, hostRegistered: false }

  test("the booking link's take-home solves back to its price, and round-trips", () => {
    expect(keepOf(cashfree, { ...booking, amount: 2447.165 })).toBe(1945.5)
    const solved = solvePrice(cashfree, booking, 1945.5)
    expect(solved).toEqual({ amount: 2447.17, exact: true, keep: 1945.5 })
    expect(keepOf(cashfree, { ...booking, amount: solved.amount })).toBe(1945.5)
  })

  test("a take-home round-trips to the paisa in the 5% band, the 18% band and the gap", () => {
    for (const keep of [500, 3333.33, 6400, 6742.5, 6800, 9000, 25_000]) {
      const solved = solvePrice(cashfree, stay, keep)
      expect(solved.exact).toBe(true)
      expect(keepOf(cashfree, { ...stay, amount: solved.amount })).toBe(keep)
    }
    const keep = keepOf(cashfree, { ...stay, amount: 8500 })
    const inGap = solvePrice(cashfree, stay, keep)
    expect(inGap.exact).toBe(true)
    expect(keepOf(cashfree, { ...stay, amount: inGap.amount })).toBe(keep)
  })

  test("a take-home two prices give, either side of the ₹7,500 edge, solves to the lower", () => {
    const top = keepOf(cashfree, { ...stay, amount: 7875 })
    const bottom = keepOf(cashfree, { ...stay, amount: 7875.01 })
    expect(bottom).toBeLessThan(top)
    const keep = Math.round(((top + bottom) / 2) * 100) / 100
    const solved = solvePrice(cashfree, stay, keep)
    expect(solved.exact).toBe(true)
    expect(solved.amount).toBeLessThanOrEqual(7875)
  })

  test("a take-home no price gives solves to the nearest one any price gives", () => {
    expect(solvePrice(cashfree, stay, -50)).toEqual({ amount: 0, exact: false, keep: 0 })
  })

  test("every take-home from ₹1 to ₹12,000 has a price", () => {
    for (let keep = 1; keep < 12_000; keep += 7.77) {
      const target = Math.round(keep * 100) / 100
      expect(solvePrice(cashfree, stay, target).exact).toBe(true)
    }
  })
})

describe("costSplit", () => {
  test("an unregistered host bears the cut's GST as a real cost", () => {
    const r = calculate(cashfree, { ...base, hostLiable: false, hostRegistered: false })
    const { back, real } = costSplit(r, "inside")
    expect([real.cutGst, back.hostCredit]).toEqual([r.commissionGst, 0])
    expect(real.cut).toBe(Math.round((r.commission - r.commissionGst) * 100) / 100)
  })

  test("a registered host on the 18% rate claims the cut's GST back", () => {
    const r = calculate(cashfree, { ...base, amount: 10_000 })
    expect(r.supplyGstPercent).toBe(18)
    const { back, real } = costSplit(r, "inside")
    expect([real.cutGst, back.hostCredit]).toEqual([0, r.commissionGst])
    expect([back.tcs, back.tds]).toEqual([r.tcs, r.tds])
  })

  test("a registered host on the 5% rate, sold without ITC, claims nothing back on the cut", () => {
    const r = calculate(cashfree, { ...base, amount: 5000 })
    expect(r.supplyGstPercent).toBe(5)
    const { back, real } = costSplit(r, "onTop")
    expect([real.cutGst, back.hostCredit, real.cut]).toEqual([r.commissionGst, 0, r.commission])
  })
})

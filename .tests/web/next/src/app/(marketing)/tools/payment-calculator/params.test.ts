import { describe, expect, test } from "bun:test"

import {
  calculate,
  normalizeMix,
} from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/calculate"
import type {
  LinkValues,
  Stored,
  Values,
} from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/params"
import {
  defaults,
  linkOf,
  opensCalculator,
  parsers,
  readStored,
  resolveValues,
  serialize,
  valueKeys,
} from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/params"
import { gateways } from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/rates"

const bookingLink = "mode=exclusive&amount=2447.165&nights=4&cut=15.5&tds=noPan"

const linkFrom = (query: string) => {
  const search = new URLSearchParams(query)
  return Object.fromEntries(
    valueKeys.map((key) => {
      const raw = search.get(key)
      return [key, raw === null ? null : parsers[key].parse(raw)]
    }),
  ) as LinkValues
}

const queryOf = (values: Values) => {
  const search = new URLSearchParams()
  const link = linkOf(values)
  for (const key of valueKeys) if (link[key] !== null) search.set(key, String(link[key]))
  return search.toString()
}

const sender: Stored = { amount: "2500", cut: "15.5", gateway: "razorpay", hostLiable: "true" }
const receiver: Stored = { amount: "4000", cut: "20", mode: "exclusive", rooms: "3", tds: "noPan" }

describe("opensCalculator", () => {
  test("a bare link shows the grid", () => {
    expect(opensCalculator(new URLSearchParams(""))).toBe(false)
    expect(opensCalculator(new URLSearchParams("utm_source=x"))).toBe(false)
  })

  test("a type, or any calculator value, opens the calculator", () => {
    expect(opensCalculator(new URLSearchParams("type=stay"))).toBe(true)
    expect(opensCalculator(new URLSearchParams(bookingLink))).toBe(true)
  })
})

describe("resolveValues", () => {
  test("on a first visit the price is ₹1,000 and every other value its default", () => {
    expect(resolveValues(linkFrom("type=stay"), {})).toEqual(defaults)
    expect([defaults.amount, defaults.keep]).toEqual([1000, 1000])
  })

  test("a tile takes the stored values, for every type", () => {
    for (const type of ["stay", "cinema"])
      expect(resolveValues(linkFrom(`type=${type}`), receiver)).toEqual({
        ...defaults,
        amount: 4000,
        cut: 20,
        mode: "exclusive",
        rooms: 3,
        tds: "noPan",
      })
  })

  test("a link value beats the stored one, and the link stands alone for the rest", () => {
    expect(resolveValues(linkFrom("type=stay&cut=12"), receiver)).toEqual({ ...defaults, cut: 12 })
  })

  test("a stored value that does not read falls back to the default", () => {
    expect(resolveValues(linkFrom(""), { amount: "abc", gateway: "paypal", tds: "x" })).toEqual(
      defaults,
    )
  })

  test("the booking link gives ₹10,278.10 and ₹7,781.99, whatever the receiver stored", () => {
    const values = resolveValues(linkFrom(bookingLink), receiver)
    const r = calculate(gateways[0], {
      amount: values.amount,
      commissionGst: values.commissionGst,
      cut: values.cut,
      extra: values.extra,
      guestFee: values.guestFee,
      hostLiable: values.hostLiable,
      hostRegistered: values.hostLiable || values.hostRegistered,
      kind: "stay",
      mix: normalizeMix(values.upi, values.card),
      mode: values.mode,
      nights: values.nights,
      split: values.split,
      tds: values.tds,
      units: values.rooms,
    })
    expect([r.guestPays, r.hostPayout]).toEqual([10_278.1, 7781.99])
  })
})

describe("linkOf", () => {
  test("a copied link carries the cut and every value off its default", () => {
    expect(queryOf(defaults)).toBe("cut=10")
    expect(queryOf(resolveValues(linkFrom(""), sender))).toBe(
      "amount=2500&cut=15.5&gateway=razorpay&hostLiable=true",
    )
  })

  test("the receiver of a copied link sees the sender's values, not their own", () => {
    for (const stored of [{}, sender]) {
      const values = resolveValues(linkFrom(""), stored)
      expect(resolveValues(linkFrom(queryOf(values)), receiver)).toEqual(values)
    }
  })
})

describe("readStored and serialize", () => {
  test("stored values round-trip", () => {
    const values: Values = { ...defaults, amount: 2447.17, card: 30, split: false, upi: 50 }
    expect(resolveValues(linkFrom(""), readStored(serialize(values)))).toEqual(values)
  })

  test("anything else in storage reads as nothing stored", () => {
    expect(readStored(null)).toEqual({})
    expect(readStored("text")).toEqual({})
    expect(readStored([1])).toEqual({})
    expect(readStored({ cut: "12", other: "1", tds: 5 })).toEqual({ cut: "12" })
  })
})

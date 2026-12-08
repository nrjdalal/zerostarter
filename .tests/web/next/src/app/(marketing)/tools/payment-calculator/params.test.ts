import { describe, expect, test } from "bun:test"

import {
  calculate,
  normalizeMix,
} from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/calculate"
import type {
  LinkSettings,
  Settings,
  StoredSettings,
} from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/params"
import {
  linkOf,
  opensCalculator,
  readStored,
  resolveSettings,
  serializeSettings,
  settingDefaults,
  settingKeys,
  settingParsers,
} from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/params"
import { gateways } from "../../../../../../../../web/next/src/app/(marketing)/tools/payment-calculator/rates"

const bookingLink = "mode=exclusive&amount=2447.165&nights=4&cut=15.5&tds=noPan"

const linkFrom = (query: string) => {
  const search = new URLSearchParams(query)
  return Object.fromEntries(
    settingKeys.map((key) => {
      const raw = search.get(key)
      return [key, raw === null ? null : settingParsers[key].parse(raw)]
    }),
  ) as LinkSettings
}

const queryOf = (settings: Settings) => {
  const search = new URLSearchParams()
  const link = linkOf(settings)
  for (const key of settingKeys) if (link[key] !== null) search.set(key, String(link[key]))
  return search.toString()
}

const sender: StoredSettings = { cut: "15.5", gateway: "razorpay", hostLiable: "true" }
const receiver: StoredSettings = { cut: "20", mode: "exclusive", tds: "noPan" }

describe("opensCalculator", () => {
  test("a bare link shows the grid", () => {
    expect(opensCalculator(new URLSearchParams(""))).toBe(false)
    expect(opensCalculator(new URLSearchParams("utm_source=x"))).toBe(false)
  })

  test("a type, or any calculator setting, opens the calculator", () => {
    expect(opensCalculator(new URLSearchParams("type=stay"))).toBe(true)
    expect(opensCalculator(new URLSearchParams(bookingLink))).toBe(true)
  })
})

describe("resolveSettings", () => {
  test("with nothing stored and no setting in the link, every setting is its default", () => {
    expect(resolveSettings(linkFrom("type=stay"), {})).toEqual(settingDefaults)
  })

  test("a stored setting beats the default", () => {
    expect(resolveSettings(linkFrom("type=stay"), receiver)).toEqual({
      ...settingDefaults,
      cut: 20,
      mode: "exclusive",
      tds: "noPan",
    })
  })

  test("a link setting beats the stored one, and the link stands alone for the rest", () => {
    expect(resolveSettings(linkFrom("type=stay&cut=12"), receiver)).toEqual({
      ...settingDefaults,
      cut: 12,
    })
  })

  test("a stored value that does not read falls back to the default", () => {
    expect(resolveSettings(linkFrom(""), { cut: "abc", gateway: "paypal", tds: "x" })).toEqual(
      settingDefaults,
    )
  })

  test("the booking link gives ₹10,278.10 and ₹7,781.99, whatever the receiver stored", () => {
    const settings = resolveSettings(linkFrom(bookingLink), receiver)
    const r = calculate(gateways[0], {
      amount: 2447.165,
      commissionGst: settings.commissionGst,
      cut: settings.cut,
      extra: 0,
      guestFee: settings.guestFee,
      hostLiable: settings.hostLiable,
      hostRegistered: settings.hostLiable || settings.hostRegistered,
      kind: "stay",
      mix: normalizeMix(settings.upi, settings.card),
      mode: settings.mode,
      nights: 4,
      split: settings.split,
      tds: settings.tds,
      units: 1,
    })
    expect([r.guestPays, r.hostPayout]).toEqual([10_278.1, 7781.99])
  })
})

describe("linkOf", () => {
  test("a copied link carries the cut and every setting off its default", () => {
    expect(queryOf(settingDefaults)).toBe("cut=10")
    expect(queryOf(resolveSettings(linkFrom(""), sender))).toBe(
      "cut=15.5&gateway=razorpay&hostLiable=true",
    )
  })

  test("the receiver of a copied link sees the sender's settings, not their own", () => {
    for (const stored of [{}, sender]) {
      const settings = resolveSettings(linkFrom(""), stored)
      expect(resolveSettings(linkFrom(queryOf(settings)), receiver)).toEqual(settings)
    }
  })
})

describe("readStored and serializeSettings", () => {
  test("a stored setting round-trips", () => {
    const settings: Settings = { ...settingDefaults, card: 30, cut: 15.5, split: false, upi: 50 }
    const text = JSON.stringify(serializeSettings(settings))
    expect(resolveSettings(linkFrom(""), readStored(text))).toEqual(settings)
  })

  test("anything else in storage reads as nothing stored", () => {
    expect(readStored(null)).toEqual({})
    expect(readStored("not json")).toEqual({})
    expect(readStored("[1]")).toEqual({})
    expect(readStored('{"cut":"12","other":"1","tds":5}')).toEqual({ cut: "12" })
  })
})

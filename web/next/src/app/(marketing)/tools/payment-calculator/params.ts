import { parseAsBoolean, parseAsFloat, parseAsInteger, parseAsStringLiteral } from "nuqs"

import type { CommissionGstMode, TaxMode, TdsCase } from "./calculate"
import { commissionGstModes, taxModes, tdsCases } from "./calculate"
import type { Gateway } from "./rates"
import { kinds } from "./rates"

const gatewayIds = ["cashfree", "razorpay"] as const satisfies readonly Gateway["id"][]

export const goals = ["keep", "price"] as const
export type Goal = (typeof goals)[number]

// WHY: nuqs caches parsed values per parser identity, so the parsers live outside the component; none has a default, so a value the link sets can be told apart from a stored one.
export const parsers = {
  amount: parseAsFloat,
  card: parseAsFloat,
  commissionGst: parseAsStringLiteral(commissionGstModes),
  cut: parseAsFloat,
  extra: parseAsFloat,
  gateway: parseAsStringLiteral(gatewayIds),
  goal: parseAsStringLiteral(goals),
  guestFee: parseAsBoolean,
  hostLiable: parseAsBoolean,
  hostRegistered: parseAsBoolean,
  keep: parseAsFloat,
  mode: parseAsStringLiteral(taxModes),
  nights: parseAsInteger,
  rooms: parseAsInteger,
  split: parseAsBoolean,
  tds: parseAsStringLiteral(tdsCases),
  type: parseAsStringLiteral(kinds.map((kind) => kind.id)),
  upi: parseAsFloat,
}

export type Values = {
  amount: number
  card: number
  commissionGst: CommissionGstMode
  cut: number
  extra: number
  gateway: Gateway["id"]
  guestFee: boolean
  hostLiable: boolean
  hostRegistered: boolean
  keep: number
  mode: TaxMode
  nights: number
  rooms: number
  split: boolean
  tds: TdsCase
  upi: number
}

export type ValueKey = keyof Values

export const defaults: Values = {
  amount: 1_000,
  card: 0,
  commissionGst: "inside",
  cut: 10,
  extra: 0,
  gateway: "cashfree",
  guestFee: false,
  hostLiable: false,
  hostRegistered: false,
  keep: 1_000,
  mode: "inclusive",
  nights: 1,
  rooms: 1,
  split: true,
  tds: "pan",
  upi: 100,
}

export const valueKeys = Object.keys(defaults) as ValueKey[]

export type LinkValues = { [K in ValueKey]: Values[K] | null }
export type Stored = Partial<Record<ValueKey, string>>

// WHY: a link with any calculator setting, such as a booking link from before `type` existed, opens the calculator as a stay; only a link with none shows the grid.
export function opensCalculator(search: URLSearchParams): boolean {
  return Object.keys(parsers).some((key) => search.has(key))
}

export function readStored(value: unknown): Stored {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value).filter(([key, entry]) => key in defaults && typeof entry === "string"),
  )
}

export function serialize(values: Partial<Values>): Stored {
  return Object.fromEntries(
    valueKeys.filter((key) => values[key] !== undefined).map((key) => [key, String(values[key])]),
  )
}

// WHY: a link that sets any value stands alone, so it shows the sender's figures whatever the receiver stored; a link with only a type, as a tile opens, takes the stored values, then the defaults.
export function resolveValues(link: LinkValues, stored: Stored): Values {
  const fromLink = valueKeys.some((key) => link[key] !== null)
  return Object.fromEntries(
    valueKeys.map((key) => {
      const raw = stored[key]
      const value = fromLink ? link[key] : raw === undefined ? null : parsers[key].parse(raw)
      return [key, value ?? defaults[key]]
    }),
  ) as Values
}

// WHY: the cut always rides along, so a link stands alone even when every other value is at its default.
export function linkOf(values: Values): LinkValues {
  return Object.fromEntries(
    valueKeys.map((key) => [
      key,
      key === "cut" || values[key] !== defaults[key] ? values[key] : null,
    ]),
  ) as LinkValues
}

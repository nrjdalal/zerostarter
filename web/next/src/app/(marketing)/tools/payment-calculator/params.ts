import { parseAsBoolean, parseAsFloat, parseAsInteger, parseAsStringLiteral } from "nuqs"

import type { CommissionGstMode, TaxMode, TdsCase } from "./calculate"
import { commissionGstModes, taxModes, tdsCases } from "./calculate"
import type { Gateway } from "./rates"
import { kinds } from "./rates"

const gatewayIds = ["cashfree", "razorpay"] as const satisfies readonly Gateway["id"][]

// WHY: nuqs caches parsed values per parser identity, so the parsers live outside the component; `type` has no default, so a link without one can be told apart.
export const bookingParsers = {
  amount: parseAsFloat.withDefault(10_000),
  extra: parseAsFloat.withDefault(0),
  nights: parseAsInteger.withDefault(1),
  rooms: parseAsInteger.withDefault(1),
  type: parseAsStringLiteral(kinds.map((kind) => kind.id)),
}

// WHY: the settings carry no default here, so a link that sets one can be told apart from a stored value.
export const settingParsers = {
  card: parseAsFloat,
  commissionGst: parseAsStringLiteral(commissionGstModes),
  cut: parseAsFloat,
  gateway: parseAsStringLiteral(gatewayIds),
  guestFee: parseAsBoolean,
  hostLiable: parseAsBoolean,
  hostRegistered: parseAsBoolean,
  mode: parseAsStringLiteral(taxModes),
  split: parseAsBoolean,
  tds: parseAsStringLiteral(tdsCases),
  upi: parseAsFloat,
}

export const parsers = { ...bookingParsers, ...settingParsers }

export type Settings = {
  card: number
  commissionGst: CommissionGstMode
  cut: number
  gateway: Gateway["id"]
  guestFee: boolean
  hostLiable: boolean
  hostRegistered: boolean
  mode: TaxMode
  split: boolean
  tds: TdsCase
  upi: number
}

export type SettingKey = keyof Settings

export const settingDefaults: Settings = {
  card: 0,
  commissionGst: "inside",
  cut: 10,
  gateway: "cashfree",
  guestFee: false,
  hostLiable: false,
  hostRegistered: false,
  mode: "inclusive",
  split: true,
  tds: "pan",
  upi: 100,
}

export const settingKeys = Object.keys(settingDefaults) as SettingKey[]

export type LinkSettings = { [K in SettingKey]: Settings[K] | null }
export type StoredSettings = Partial<Record<SettingKey, string>>

// WHY: a link with any calculator setting, such as a booking link from before `type` existed, opens the calculator as a stay; only a link with none shows the grid.
export function opensCalculator(search: URLSearchParams): boolean {
  return Object.keys(parsers).some((key) => search.has(key))
}

export function readStored(text: string | null): StoredSettings {
  try {
    const value: unknown = JSON.parse(text ?? "{}")
    if (!value || typeof value !== "object") return {}
    return Object.fromEntries(
      Object.entries(value).filter(
        ([key, entry]) => key in settingDefaults && typeof entry === "string",
      ),
    )
  } catch {
    return {}
  }
}

export function serializeSettings(settings: Partial<Settings>): StoredSettings {
  return Object.fromEntries(
    settingKeys
      .filter((key) => settings[key] !== undefined)
      .map((key) => [key, String(settings[key])]),
  )
}

// WHY: a link that sets any setting stands alone, so the sender's figures show whatever the receiver stored; without one, stored values beat the defaults.
export function resolveSettings(link: LinkSettings, stored: StoredSettings): Settings {
  const fromLink = settingKeys.some((key) => link[key] !== null)
  return Object.fromEntries(
    settingKeys.map((key) => {
      const raw = stored[key]
      const value = fromLink ? link[key] : raw === undefined ? null : settingParsers[key].parse(raw)
      return [key, value ?? settingDefaults[key]]
    }),
  ) as Settings
}

// WHY: the cut always rides along, so a link stands alone even when every other setting is at its default.
export function linkOf(settings: Settings): LinkSettings {
  return Object.fromEntries(
    settingKeys.map((key) => [
      key,
      key === "cut" || settings[key] !== settingDefaults[key] ? settings[key] : null,
    ]),
  ) as LinkSettings
}

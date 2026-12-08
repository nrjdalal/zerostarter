import type { Band, Gateway, Kind, KindId, Method } from "./rates"
import { kinds, rules } from "./rates"

export const taxModes = ["inclusive", "exclusive"] as const
export const commissionGstModes = ["inside", "onTop"] as const
export const tdsCases = ["pan", "nil", "noPan"] as const

export type TaxMode = (typeof taxModes)[number]
export type CommissionGstMode = (typeof commissionGstModes)[number]
export type TdsCase = (typeof tdsCases)[number]

export type Scenario = {
  amount: number
  commissionGst: CommissionGstMode
  cut: number
  extra: number
  guestFee: boolean
  hostLiable: boolean
  hostRegistered: boolean
  kind: KindId
  mix: Record<Method, number>
  mode: TaxMode
  nights: number
  split: boolean
  tds: TdsCase
  units: number
}

export type Payer = "exempt" | "host" | "nobody" | "platform"

export type Breakdown = {
  cardGstExempt: boolean
  commission: number
  commissionGst: number
  creditUsed: number
  gatewayFee: number
  gatewayGst: number
  government: number
  guestFeeAmount: number
  guestFeeGst: number
  guestPays: number
  hostCredit: boolean
  hostGets: number
  hostPayout: number
  methodFee: number
  methodGst: number
  outputGst: number
  platformKeeps: number
  splitBlocked: boolean
  splitFee: number
  splitGst: number
  supplyGst: number
  supplyGstPaidBy: Payer
  supplyGstPercent: number
  supplyValue: number
  tcs: number
  tds: number
  unusedCredit: number
}

// WHY: the nudge rounds a half paisa up despite float error, as the source deck's r2 does, so totals match it to the paisa.
const round = (paise: number) => Math.round(paise + 1e-7)
const toRupees = (paise: number) => paise / 100
const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min

export function kindOf(id: KindId): Kind {
  return kinds.find((kind) => kind.id === id) ?? kinds[0]
}

export function normalizeMix(upi: number, card: number): Record<Method, number> {
  const u = Number.isFinite(upi) ? clamp(upi, 0, 100) : 100
  const c = clamp(card, 0, 100 - u)
  return { card: c, foreign: 100 - u - c, upi: u }
}

export function parseAmount(text: string): number | null {
  const cleaned = text.replaceAll(",", "").trim()
  if (!/^\d*\.?\d*$/.test(cleaned) || !/\d/.test(cleaned)) return null
  return Number(cleaned)
}

function bandOf({ amount, kind, mode }: Pick<Scenario, "amount" | "kind" | "mode">): Band {
  const { bands } = kindOf(kind)
  // WHY: the band reads one unit's value before GST (R12); inclusive takes the first band its price, less that band's own rate, fits.
  for (const band of bands) {
    const value = mode === "inclusive" ? amount / (1 + band.percent / 100) : amount
    if (band.below !== undefined ? value < band.below : value <= (band.upTo ?? Infinity))
      return band
  }
  return bands[bands.length - 1]
}

export function gstRate(scenario: Pick<Scenario, "amount" | "kind" | "mode">): number {
  return bandOf(scenario).percent
}

function payerOf(kind: Kind, percent: number, scenario: Scenario): Payer {
  if (percent === 0) return "exempt"
  if (kind.payer === "platform") return "platform"
  if (kind.payer === "stay") return scenario.hostLiable ? "host" : "platform"
  return scenario.hostLiable || scenario.hostRegistered ? "host" : "nobody"
}

export function calculate(gateway: Gateway, scenario: Scenario): Breakdown {
  const kind = kindOf(scenario.kind)
  const days = kind.perDay ? Math.floor(clamp(scenario.nights, 1, 365)) : 1
  const units = Math.floor(clamp(scenario.units, 1, 1000))
  const extra = kind.perDay ? clamp(scenario.extra, 0, 1e10) : 0
  const perUnit = clamp(scenario.amount, 0, 1e10) + extra
  const cut = clamp(scenario.cut, 0, 100) / 100
  const feeGst = rules.feeGst.percent / 100
  const inclusive = scenario.mode === "inclusive"

  const band = bandOf({ amount: perUnit, kind: scenario.kind, mode: scenario.mode })
  const slab = band.percent
  const supplyGstPaidBy = payerOf(kind, slab, scenario)
  const supplyGstPercent = supplyGstPaidBy === "nobody" ? 0 : slab
  const count = units * days
  const unitDay = inclusive ? (perUnit * 100) / (1 + supplyGstPercent / 100) : perUnit * 100
  const value = unitDay * count

  // WHY: GST is rounded per unit per day, then times the count, which is how a ₹2,447.165 × 4 booking gets its ₹489.44.
  const supplyGst = round(unitDay * (supplyGstPercent / 100)) * count
  const guestFeeAmount =
    !inclusive && scenario.guestFee ? round(value * (rules.guestFee.percent / 100)) : 0
  const guestFeeGst = round(guestFeeAmount * feeGst)
  const guestPays = inclusive
    ? round(perUnit * 100 * count)
    : round(value + supplyGst + guestFeeAmount + guestFeeGst)
  const supplyValue = guestPays - supplyGst - guestFeeAmount - guestFeeGst

  const onTop = scenario.commissionGst === "onTop"
  const commission = round(supplyValue * cut)
  const commissionGst = round(onTop ? commission * feeGst : (commission * feeGst) / (1 + feeGst))
  const hostGets = supplyValue - commission - (onTop ? commissionGst : 0)
  const tcs = supplyGstPaidBy === "host" ? round(supplyValue * (rules.tcs.percent / 100)) : 0
  const tds = round(supplyValue * (rules.tds[scenario.tds] / 100))

  const cardGstExempt = guestPays <= rules.cardExemptUpTo * 100
  const methods = Object.keys(scenario.mix) as Method[]
  const share = (method: Method) =>
    guestPays * (scenario.mix[method] / 100) * (gateway.methods[method].percent / 100)
  const methodFee = round(methods.reduce((sum, method) => sum + share(method), 0))
  // WHY: only the card settlement of a payment up to ₹2,000 is exempt (R42); UPI and foreign cards keep their GST.
  const taxedShare = methods.reduce(
    (sum, method) => sum + (method === "card" && cardGstExempt ? 0 : share(method)),
    0,
  )
  const methodGst = round(taxedShare * feeGst)
  const splitBase = gateway.split.base === "host" ? hostGets : guestPays
  const splitFee = scenario.split ? round(splitBase * (gateway.split.percent / 100)) : 0
  const splitGst = round(splitFee * feeGst)
  const gatewayFee = methodFee + splitFee
  const gatewayGst = methodGst + splitGst

  // WHY: gateway GST is credit against the platform's own 18% output only, never against s.9(5) GST, which is paid in cash (R41).
  const outputGst = commissionGst + guestFeeGst
  const creditUsed = Math.min(gatewayGst, outputGst)
  const unusedCredit = gatewayGst - creditUsed
  const government = supplyGst + outputGst + unusedCredit
  const platformKeeps = guestPays - hostGets - government - gatewayFee

  return {
    cardGstExempt: cardGstExempt && scenario.mix.card > 0,
    commission: toRupees(commission),
    commissionGst: toRupees(commissionGst),
    creditUsed: toRupees(creditUsed),
    gatewayFee: toRupees(gatewayFee),
    gatewayGst: toRupees(gatewayGst),
    government: toRupees(government),
    guestFeeAmount: toRupees(guestFeeAmount),
    guestFeeGst: toRupees(guestFeeGst),
    guestPays: toRupees(guestPays),
    // WHY: a registered host takes the cut's GST back as input credit only while its own supply is taxed with ITC (pack section 6).
    hostCredit: (scenario.hostLiable || scenario.hostRegistered) && slab > 0 && !band.noItc,
    hostGets: toRupees(hostGets),
    hostPayout: toRupees(hostGets - tcs - tds),
    methodFee: toRupees(methodFee),
    methodGst: toRupees(methodGst),
    outputGst: toRupees(outputGst),
    platformKeeps: toRupees(platformKeeps),
    splitBlocked: scenario.split && gateway.split.inrOnly && scenario.mix.foreign > 0,
    splitFee: toRupees(splitFee),
    splitGst: toRupees(splitGst),
    supplyGst: toRupees(supplyGst),
    supplyGstPaidBy,
    supplyGstPercent,
    supplyValue: toRupees(supplyValue),
    tcs: toRupees(tcs),
    tds: toRupees(tds),
    unusedCredit: toRupees(unusedCredit),
  }
}

export const shareKeys = ["hostPayout", "platformKeeps", "taxes", "gatewayFee"] as const
export type ShareKey = (typeof shareKeys)[number]

// WHY: each share of what the guest pays rounds to a tenth and the largest takes the remainder, so the four always read 100.0% together, a loss as a negative share.
export function sharesOf(result: Breakdown): Record<ShareKey, number> {
  const parts: Record<ShareKey, number> = {
    gatewayFee: result.gatewayFee,
    hostPayout: result.hostPayout,
    platformKeeps: result.platformKeeps,
    taxes: result.government + result.tcs + result.tds,
  }
  const whole = Math.round(result.guestPays * 100)
  const tenths = shareKeys.map((key) =>
    whole > 0 ? Math.round((Math.round(parts[key] * 100) / whole) * 1000) : 0,
  )
  const largest = shareKeys.indexOf(
    shareKeys.reduce((top, key) => (parts[key] > parts[top] ? key : top)),
  )
  if (whole > 0) tenths[largest] += 1000 - tenths.reduce((sum, tenth) => sum + tenth, 0)
  return Object.fromEntries(shareKeys.map((key, index) => [key, tenths[index] / 10])) as Record<
    ShareKey,
    number
  >
}

export type RateGap = { high: number; highFrom: number; low: number; lowTo: number }

// WHY: the band reads the value before GST (R4, R12), so an inclusive price above one band's top at its own rate but not yet past the next band's bottom fits neither; bandOf then takes the higher rate, so tax is never understated.
export function rateGap({
  amount,
  kind,
  mode,
}: Pick<Scenario, "amount" | "kind" | "mode">): RateGap | null {
  if (mode !== "inclusive") return null
  const { bands } = kindOf(kind)
  for (const [index, band] of bands.slice(0, -1).entries()) {
    const next = bands[index + 1]
    const limit = band.upTo ?? band.below
    if (limit === undefined) continue
    const top = limit * (100 + band.percent)
    const bottom = limit * (100 + next.percent)
    const lowTo = (band.upTo !== undefined ? top : top - 1) / 100
    const highFrom = (band.upTo !== undefined ? bottom + 1 : bottom) / 100
    if (amount > lowTo && amount < highFrom)
      return { high: next.percent, highFrom, low: band.percent, lowTo }
  }
  return null
}

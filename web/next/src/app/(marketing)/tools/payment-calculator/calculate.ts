import type { Gateway, Method } from "./rates"
import { rules } from "./rates"

export const taxModes = ["inclusive", "exclusive"] as const

export type TaxMode = (typeof taxModes)[number]

export type Scenario = {
  amount: number
  cut: number
  guestFee: boolean
  hostGst: boolean
  mix: Record<Method, number>
  mode: TaxMode
  nights: number
  split: boolean
}

export type Breakdown = {
  commission: number
  commissionGst: number
  gatewayFee: number
  government: number
  guestFeeAmount: number
  guestFeeGst: number
  guestPays: number
  hostGets: number
  methodFee: number
  platformKeeps: number
  splitBlocked: boolean
  splitFee: number
  stayGst: number
  stayGstPaidBy: "host" | "platform"
  stayGstPercent: number
  stayValue: number
  tcs: number
  tds: number
}

// WHY: the nudge rounds a half paisa up despite float error, as the source deck's r2 does, so totals match it to the paisa.
const round = (paise: number) => Math.round(paise + 1e-7)
const toRupees = (paise: number) => paise / 100
const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min

export function normalizeMix(upi: number, card: number): Record<Method, number> {
  const u = Number.isFinite(upi) ? clamp(upi, 0, 100) : 100
  const c = clamp(card, 0, 100 - u)
  return { card: c, foreign: 100 - u - c, upi: u }
}

export function gstRate({ amount, mode }: Pick<Scenario, "amount" | "mode">): number {
  const { above, below, nightly } = rules.stayGst
  // WHY: the amount is one night; inclusive reads the band on it less the lower band's GST, as the source deck does.
  const value = mode === "inclusive" ? amount / (1 + below.percent / 100) : amount
  return value <= nightly ? below.percent : above.percent
}

export function calculate(gateway: Gateway, scenario: Scenario): Breakdown {
  const amount = clamp(scenario.amount, 0, 1e10) * 100
  const nights = Math.floor(clamp(scenario.nights, 1, 365))
  const cut = clamp(scenario.cut, 0, 100) / 100
  const gst = rules.feeGst.percent / 100
  const inclusive = scenario.mode === "inclusive"
  const stayGstPercent = gstRate({ amount: amount / 100, mode: scenario.mode })
  const night = inclusive ? amount / (1 + stayGstPercent / 100) : amount
  const value = night * nights

  // WHY: the tax is rounded per night, then times the nights, which is how a ₹2,447.165 × 4 booking gets its ₹489.44.
  const stayGst = round(night * (stayGstPercent / 100)) * nights
  const guestFeeAmount =
    !inclusive && scenario.guestFee ? round(value * (rules.guestFee.percent / 100)) : 0
  const guestFeeGst = round(guestFeeAmount * gst)
  const guestPays = inclusive
    ? round(amount * nights)
    : round(value + stayGst + guestFeeAmount + guestFeeGst)
  const hostGets = round(value * (1 - cut))
  const commissionGst = round(value * cut * gst)
  const tcs = scenario.hostGst ? round(value * (rules.tcs.percent / 100)) : 0
  const tds = round(value * (rules.tds.percent / 100))

  const methodRate = (Object.keys(scenario.mix) as Method[]).reduce(
    (sum, method) => sum + (scenario.mix[method] / 100) * (gateway.methods[method].percent / 100),
    0,
  )
  const methodFee = round(guestPays * methodRate * (1 + gst))
  const splitBase = gateway.split.base === "host" ? hostGets : guestPays
  const splitFee = scenario.split ? round(splitBase * (gateway.split.percent / 100) * (1 + gst)) : 0
  const gatewayFee = methodFee + splitFee

  const government = stayGst + guestFeeGst + commissionGst
  const platformKeeps = guestPays - hostGets - government - gatewayFee

  return {
    commission: toRupees(platformKeeps + gatewayFee + commissionGst - guestFeeAmount),
    commissionGst: toRupees(commissionGst),
    gatewayFee: toRupees(gatewayFee),
    government: toRupees(government),
    guestFeeAmount: toRupees(guestFeeAmount),
    guestFeeGst: toRupees(guestFeeGst),
    guestPays: toRupees(guestPays),
    hostGets: toRupees(hostGets),
    methodFee: toRupees(methodFee),
    platformKeeps: toRupees(platformKeeps),
    splitBlocked: scenario.split && gateway.split.inrOnly && scenario.mix.foreign > 0,
    splitFee: toRupees(splitFee),
    stayGst: toRupees(stayGst),
    stayGstPaidBy: scenario.hostGst ? "host" : "platform",
    stayGstPercent,
    stayValue: toRupees(guestPays - stayGst - guestFeeAmount - guestFeeGst),
    tcs: toRupees(tcs),
    tds: toRupees(tds),
  }
}

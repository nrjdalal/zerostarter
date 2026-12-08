import { parseAsBoolean, parseAsFloat, parseAsInteger, parseAsStringLiteral } from "nuqs"

import { commissionGstModes, taxModes, tdsCases } from "./calculate"
import type { Gateway } from "./rates"
import { kinds } from "./rates"

const gatewayIds = ["cashfree", "razorpay"] as const satisfies readonly Gateway["id"][]

// WHY: nuqs caches parsed values per parser identity, so the parsers live outside the component; `type` has no default, so a link without one can be told apart.
export const parsers = {
  amount: parseAsFloat.withDefault(10_000),
  card: parseAsFloat.withDefault(0),
  commissionGst: parseAsStringLiteral(commissionGstModes).withDefault("inside"),
  cut: parseAsFloat.withDefault(10),
  extra: parseAsFloat.withDefault(0),
  gateway: parseAsStringLiteral(gatewayIds).withDefault("cashfree"),
  guestFee: parseAsBoolean.withDefault(false),
  hostLiable: parseAsBoolean.withDefault(false),
  hostRegistered: parseAsBoolean.withDefault(false),
  mode: parseAsStringLiteral(taxModes).withDefault("inclusive"),
  nights: parseAsInteger.withDefault(1),
  rooms: parseAsInteger.withDefault(1),
  split: parseAsBoolean.withDefault(true),
  tds: parseAsStringLiteral(tdsCases).withDefault("pan"),
  type: parseAsStringLiteral(kinds.map((kind) => kind.id)),
  upi: parseAsFloat.withDefault(100),
}

// WHY: a link with any calculator setting, such as a booking link from before `type` existed, opens the calculator as a stay; only a link with none shows the grid.
export function opensCalculator(search: URLSearchParams): boolean {
  return Object.keys(parsers).some((key) => search.has(key))
}

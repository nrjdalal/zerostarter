export type Evidence = "confirmed" | "estimated" | "measured" | "open"

export type Rate = {
  evidence: Evidence
  percent: number
  source: string
}

export type Method = "card" | "foreign" | "upi"

export type Gateway = {
  id: "cashfree" | "razorpay"
  methods: Record<Method, Rate>
  name: string
  notes: string[]
  split: Rate & { base: "full" | "host"; inrOnly: boolean; product: string }
}

export type SourceId =
  | "R8"
  | "R11"
  | "R12"
  | "R15"
  | "R21"
  | "R22"
  | "R23"
  | "R25"
  | "R27"
  | "R33"
  | "R34"
  | "R41"
  | "R42"
  | "R47"

export const sources: Record<SourceId, { title: string; url: string }> = {
  R8: {
    title: "CGST Act s.52: TCS on the net value, leaving out s.9(5) services",
    url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter10/section52_v1.00.html",
  },
  R11: {
    title: "Notification 11/2017-Central Tax (Rate): service rates",
    url: "https://taxinformation.cbic.gov.in/view-pdf/1000997/ENG/Notifications",
  },
  R12: {
    title: "Notification 20/2019-CT(R): value of supply per unit per day",
    url: "https://taxinformation.cbic.gov.in/view-pdf/1000907/ENG/Notifications",
  },
  R15: {
    title: "Notification 15/2025-CT(R): stays up to ₹7,500, wellness, cinema and IPL-type rates",
    url: "https://taxinformation.cbic.gov.in/view-pdf/1010453/ENG/Notifications",
  },
  R21: {
    title: "Notification 12/2017-Central Tax (Rate): exemptions",
    url: "https://taxinformation.cbic.gov.in/view-pdf/1000996/ENG/Notifications",
  },
  R22: {
    title: "Notification 2/2018-CT(R): tickets up to ₹500 exempt",
    url: "https://taxinformation.cbic.gov.in/view-pdf/1000958/ENG/Notifications",
  },
  R23: {
    title: "Notification 04/2022-CT(R): art and culture classes by an individual",
    url: "https://taxinformation.cbic.gov.in/view-pdf/1009434/ENG/Notifications",
  },
  R25: {
    title: "Notification 17/2017-Central Tax (Rate): the s.9(5) list",
    url: "https://taxinformation.cbic.gov.in/view-pdf/1000990/ENG/Notifications",
  },
  R27: {
    title: "Notification 17/2021-CT(R): restaurant service under s.9(5)",
    url: "https://taxinformation.cbic.gov.in/view-pdf/1000875/ENG/Notifications",
  },
  R33: {
    title: "Notification 15/2024-Central Tax: TCS at 0.5%",
    url: "https://taxinformation.cbic.gov.in/view-pdf/1010100/ENG/Notifications",
  },
  R34: {
    title: "Notification 65/2017-Central Tax: small hosts through a platform need not register",
    url: "https://taxinformation.cbic.gov.in/view-pdf/1000808/ENG/Notifications",
  },
  R41: {
    title: "Circular 240/34/2024-GST: s.9(5) tax in cash; credit only for own services",
    url: "https://taxinformation.cbic.gov.in/view-pdf/1003254/ENG/Circulars",
  },
  R42: {
    title: "Circular 245/02/2025-GST: card settlement up to ₹2,000 exempt",
    url: "https://taxinformation.cbic.gov.in/view-pdf/1003261/ENG/Circulars",
  },
  R47: {
    title:
      "Income-tax Act, 2025 s.393(1) Table Sl. 8(v), s.393(4) Sl. 11, s.397(2): e-commerce TDS",
    url: "https://egazette.gov.in/WriteReadData/2025/265620.pdf",
  },
}

export type Band = { below?: number; noItc?: boolean; percent: number; upTo?: number }

export type KindId =
  | "activity"
  | "art-class"
  | "cab-18"
  | "cab-5"
  | "casino"
  | "catering"
  | "cinema"
  | "class"
  | "event"
  | "meal"
  | "museum"
  | "park"
  | "religious-stay"
  | "stay"
  | "tour"
  | "tour-package"
  | "wellness"

export type Kind = {
  bands: Band[]
  evidence: Evidence
  id: KindId
  label: string
  // WHY: "stay" is s.9(5) only while the host is not liable to register; "platform" is s.9(5) always; "host" is never s.9(5).
  payer: "host" | "platform" | "stay"
  perDay: boolean
  refs: SourceId[]
}

// WHY: in the order the slab map lists them, stays first, so the select reads like the map.
export const kinds: Kind[] = [
  {
    bands: [{ noItc: true, percent: 5, upTo: 7500 }, { percent: 18 }],
    evidence: "confirmed",
    id: "stay",
    label: "Stay",
    payer: "stay",
    perDay: true,
    refs: ["R11", "R12", "R15", "R25"],
  },
  {
    bands: [{ below: 1000, percent: 0 }, { noItc: true, percent: 5, upTo: 7500 }, { percent: 18 }],
    evidence: "confirmed",
    id: "religious-stay",
    label: "Stay in a religious trust's precincts",
    payer: "stay",
    perDay: true,
    refs: ["R21", "R11", "R25"],
  },
  {
    bands: [{ noItc: true, percent: 5 }],
    evidence: "confirmed",
    id: "tour-package",
    label: "Tour with stay and transport in one price",
    payer: "host",
    perDay: false,
    refs: ["R11"],
  },
  {
    bands: [{ percent: 18 }],
    evidence: "open",
    id: "tour",
    label: "Other tour or guide",
    payer: "host",
    perDay: false,
    refs: ["R11"],
  },
  {
    bands: [{ percent: 18 }],
    evidence: "open",
    id: "activity",
    label: "Activity or sport",
    payer: "host",
    perDay: false,
    refs: ["R11"],
  },
  {
    bands: [{ percent: 18 }],
    evidence: "confirmed",
    id: "park",
    label: "Theme or water park",
    payer: "host",
    perDay: false,
    refs: ["R11"],
  },
  {
    bands: [{ noItc: true, percent: 5 }],
    evidence: "confirmed",
    id: "wellness",
    label: "Wellness: yoga, spa, gym",
    payer: "host",
    perDay: false,
    refs: ["R11", "R15"],
  },
  {
    bands: [{ percent: 0, upTo: 500 }, { percent: 18 }],
    evidence: "confirmed",
    id: "event",
    label: "Event ticket",
    payer: "host",
    perDay: false,
    refs: ["R21", "R22", "R11"],
  },
  {
    bands: [{ percent: 0 }],
    evidence: "confirmed",
    id: "museum",
    label: "Museum, zoo or park entry",
    payer: "host",
    perDay: false,
    refs: ["R21"],
  },
  {
    bands: [{ percent: 5, upTo: 100 }, { percent: 18 }],
    evidence: "confirmed",
    id: "cinema",
    label: "Cinema",
    payer: "host",
    perDay: false,
    refs: ["R11", "R15"],
  },
  {
    bands: [{ percent: 40 }],
    evidence: "confirmed",
    id: "casino",
    label: "IPL-type event or casino",
    payer: "host",
    perDay: false,
    refs: ["R11", "R15"],
  },
  {
    bands: [{ percent: 0 }],
    evidence: "confirmed",
    id: "art-class",
    label: "Art or culture class by an individual",
    payer: "host",
    perDay: false,
    refs: ["R21", "R23"],
  },
  {
    bands: [{ percent: 18 }],
    evidence: "open",
    id: "class",
    label: "Other class",
    payer: "host",
    perDay: false,
    refs: ["R11"],
  },
  {
    bands: [{ noItc: true, percent: 5 }],
    evidence: "confirmed",
    id: "meal",
    label: "Meal by a restaurant",
    payer: "platform",
    perDay: false,
    refs: ["R11", "R27"],
  },
  {
    bands: [{ noItc: true, percent: 5 }],
    evidence: "confirmed",
    id: "catering",
    label: "Outdoor catering",
    payer: "host",
    perDay: false,
    refs: ["R11"],
  },
  {
    bands: [{ noItc: true, percent: 5 }],
    evidence: "confirmed",
    id: "cab-5",
    label: "Cab transfer, 5% without ITC",
    payer: "platform",
    perDay: false,
    refs: ["R25", "R15"],
  },
  {
    bands: [{ percent: 18 }],
    evidence: "confirmed",
    id: "cab-18",
    label: "Cab transfer, 18% with ITC",
    payer: "platform",
    perDay: false,
    refs: ["R25", "R11"],
  },
]

const CASHFREE_PRICING = "https://www.cashfree.com/payment-gateway-charges/"
const RAZORPAY_PRICING = "https://razorpay.com/pricing/"

export const gateways: Gateway[] = [
  {
    id: "cashfree",
    methods: {
      card: { evidence: "measured", percent: 1.95, source: CASHFREE_PRICING },
      foreign: { evidence: "measured", percent: 2.99, source: CASHFREE_PRICING },
      upi: { evidence: "measured", percent: 1.95, source: CASHFREE_PRICING },
    },
    name: "Cashfree",
    notes: [
      "Easy Split does not say if its 0.20% is on the full payment or the host's share; this takes the full payment.",
      "It holds a host's money until a set date, and splits refunds even after the host is paid.",
      "It does not say if Easy Split works on a foreign card payment.",
    ],
    split: {
      base: "full",
      evidence: "estimated",
      inrOnly: false,
      percent: 0.2,
      product: "Easy Split",
      source: "https://www.cashfree.com/docs/payments/split/faq",
    },
  },
  {
    id: "razorpay",
    methods: {
      card: { evidence: "measured", percent: 2, source: RAZORPAY_PRICING },
      foreign: { evidence: "measured", percent: 3, source: RAZORPAY_PRICING },
      upi: { evidence: "measured", percent: 2, source: RAZORPAY_PRICING },
    },
    name: "Razorpay",
    notes: [
      "Route's 0.25% is the list rate on its pricing page; sales quotes the final rate.",
      "Route holds a host's share with no end date, or until a set time such as check-in.",
      "Foreign cards can add 1% for chargeback cover, plus FX charges it does not publish; neither is counted here.",
    ],
    split: {
      base: "host",
      evidence: "measured",
      inrOnly: true,
      percent: 0.25,
      product: "Route",
      source: RAZORPAY_PRICING,
    },
  },
]

export const rules = {
  cardExemptUpTo: 2000,
  feeGst: { evidence: "confirmed", percent: 18, refs: ["R11"] },
  guestFee: { evidence: "estimated", percent: 5 },
  tcs: { evidence: "confirmed", percent: 0.5, refs: ["R8", "R33"] },
  tds: {
    evidence: "confirmed",
    nil: 0,
    noPan: 5,
    pan: 0.1,
    refs: ["R47"],
  },
} as const

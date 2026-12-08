export type Evidence = "estimated" | "measured"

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

const CASHFREE_PRICING = "https://www.cashfree.com/payment-gateway-charges/"
const RAZORPAY_PRICING = "https://razorpay.com/pricing/"
const GST_COUNCIL_56 =
  "https://gstcouncil.gov.in/sites/default/files/2025-09/press_release_press_information_bureau.pdf"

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
  feeGst: { evidence: "measured", percent: 18, source: GST_COUNCIL_56 },
  guestFee: { evidence: "estimated", percent: 5 },
  stayGst: {
    above: {
      evidence: "measured",
      percent: 18,
      source: "https://gstcouncil.gov.in/sites/default/files/2024-02/gstservicerates.pdf",
    },
    below: { evidence: "measured", percent: 5, source: GST_COUNCIL_56 },
    nightly: 7500,
  },
  tcs: {
    evidence: "measured",
    percent: 0.5,
    source:
      "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter10/section52_v1.00.html",
  },
  tds: {
    evidence: "measured",
    percent: 0.1,
    source: "https://www.incometaxindia.gov.in/w/section-194-o-5",
  },
} as const

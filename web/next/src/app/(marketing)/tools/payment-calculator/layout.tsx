import type { Metadata } from "next"
import type { ReactNode } from "react"

export const metadata: Metadata = {
  description:
    "What a guest pays for a booking, and where each rupee goes on Cashfree and Razorpay.",
  title: "Payment gateway fee calculator",
}

export default function PaymentCalculatorLayout({ children }: { children: ReactNode }) {
  return children
}

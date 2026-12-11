import type { Metadata } from "next"
import type { ReactNode } from "react"

// WHY: the page is a Client Component, which cannot export metadata, so its title and canonical live here.
export const metadata: Metadata = {
  title: "Waitlist",
  alternates: { canonical: "/waitlist" },
}

const WaitlistLayout = ({ children }: { children: ReactNode }) => children

export default WaitlistLayout

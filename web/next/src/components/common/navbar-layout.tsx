import { Suspense } from "react"

import { NavbarLayoutMark } from "@/components/common/lazy-navbar"
import { Navbar } from "@/components/common/navbar"

export default function NavbarLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense>
        <Navbar />
      </Suspense>
      <NavbarLayoutMark>{children}</NavbarLayoutMark>
    </>
  )
}

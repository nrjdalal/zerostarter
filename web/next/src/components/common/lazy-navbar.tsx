"use client"

import { createContext, lazy, use } from "react"

const Navbar = lazy(() =>
  import("@/components/common/navbar").then((module) => ({ default: module.Navbar })),
)
const InNavbarLayout = createContext(false)

export function NavbarLayoutMark({ children }: { children: React.ReactNode }) {
  return <InNavbarLayout value>{children}</InNavbarLayout>
}

export function LazyNavbar() {
  return use(InNavbarLayout) ? null : <Navbar />
}

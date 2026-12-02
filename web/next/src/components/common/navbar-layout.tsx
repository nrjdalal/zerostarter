import { Suspense } from "react"

import { Navbar } from "@/components/common/navbar"

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Suspense>
        <Navbar />
      </Suspense>
      {children}
    </>
  )
}

"use client"

import { Navbar } from "@/components/common/navbar"
import { RouteError } from "@/components/common/route-error"

const Error = (props: { error: Error & { digest?: string }; reset: () => void }) => {
  return (
    <>
      <Navbar />
      <RouteError {...props} className="min-h-svh" />
    </>
  )
}

export default Error

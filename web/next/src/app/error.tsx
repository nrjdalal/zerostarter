"use client"

import { GateNavbar } from "@/components/common/navbar"
import { RouteError } from "@/components/common/route-error"

const Error = (props: { error: Error & { digest?: string }; retry: () => void }) => {
  return (
    <>
      <GateNavbar />
      <RouteError {...props} className="min-h-svh" />
    </>
  )
}

export default Error

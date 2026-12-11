"use client"

import { ShellErrorNavbar } from "@/components/common/navbar"
import { RouteError } from "@/components/common/route-error"

const Error = (props: { error: Error & { digest?: string }; reset: () => void }) => {
  return (
    <>
      <ShellErrorNavbar />
      <RouteError {...props} className="min-h-svh" />
    </>
  )
}

export default Error

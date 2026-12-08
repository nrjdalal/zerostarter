"use client"

import { RouteError } from "@/components/common/route-error"

const Error = (props: { error: Error & { digest?: string }; reset: () => void }) => {
  return <RouteError {...props} className="flex-1" />
}

export default Error

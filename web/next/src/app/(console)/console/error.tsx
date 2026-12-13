"use client"

import { RouteError } from "@/components/common/route-error"

const Error = (props: { error: { digest?: string } & Error; retry: () => void }) => {
  return <RouteError {...props} className="flex-1" />
}

export default Error

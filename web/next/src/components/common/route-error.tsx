"use client"
"use no memo"

// WHY: for size alone, as in error-state.tsx.

import { OUR_FAULT } from "@packages/shared/errors"
import { useEffect } from "react"

import { ErrorState } from "@/components/common/error-state"

export const RouteError = ({
  error,
  retry,
  className,
}: {
  error: Error & { digest?: string }
  retry: () => void
  className?: string
}) => {
  useEffect(() => {
    // oxlint-disable-next-line no-console
    console.error(error)
  }, [error])

  return <ErrorState className={className} description={OUR_FAULT} level={1} onRetry={retry} />
}

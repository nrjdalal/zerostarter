"use client"
"use no memo"

// WHY: for size alone, as in error-state.tsx.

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

  return (
    <ErrorState
      className={className}
      description="Something went wrong. Try again."
      level={1}
      onRetry={retry}
      title="Can't load this page."
    />
  )
}

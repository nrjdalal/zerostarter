"use client"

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
      description="An unexpected error occurred while loading this page."
      level={1}
      onRetry={retry}
    />
  )
}

import { RiRefreshLine } from "@remixicon/react"
import type { ReactNode } from "react"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"

export const RetryButton = ({ onRetry }: { onRetry: () => void }) => {
  return (
    <Button variant="outline" onClick={() => onRetry()}>
      <RiRefreshLine />
      Try again
    </Button>
  )
}

const TITLE = "Something went wrong"

// WHY: a route's error body is the page, so it passes level 1 and its title is the page's one h1; a table's error sits under its page's own h1 and passes none.
export const ErrorState = ({
  className,
  compact,
  description,
  level,
  onRetry,
}: {
  className?: string
  compact?: boolean
  description?: ReactNode
  level?: 1
  onRetry?: () => void
}) => {
  if (compact) {
    return (
      <div className="flex items-center justify-center gap-2 py-2 text-sm text-destructive">
        {TITLE}
        {onRetry && <RetryButton onRetry={onRetry} />}
      </div>
    )
  }
  return (
    <Empty className={className}>
      <EmptyHeader>
        <EmptyTitle role={level && "heading"} aria-level={level}>
          {TITLE}
        </EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {onRetry && (
        <EmptyContent>
          <RetryButton onRetry={onRetry} />
        </EmptyContent>
      )}
    </Empty>
  )
}

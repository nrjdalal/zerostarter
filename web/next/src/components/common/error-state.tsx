"use no memo"

// WHY: every page ships this file, and React Compiler's caching would be most of it for a card that draws once.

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

// WHY: a route's error body is the page, so it passes level 1 and its title is the page's one h1; a table's error sits under its page's own h1 and passes none.
export const ErrorState = ({
  className,
  description,
  level,
  onRetry,
  title = "Can't load this page.",
}: {
  className?: string
  description?: ReactNode
  level?: 1
  onRetry?: () => void
  title?: string
}) => {
  return (
    <Empty className={className}>
      <EmptyHeader>
        <EmptyTitle role={level && "heading"} aria-level={level}>
          {title}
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

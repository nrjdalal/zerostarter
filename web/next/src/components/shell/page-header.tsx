import { cn } from "cn"
import * as React from "react"

// The title/description/actions row for a protected page: owns the heading typography and spacing so pages never hand-roll the header layout.
const PageHeader = ({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode
  description?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}) => {
  return (
    <div
      data-slot="page-header"
      className={cn("mb-6 flex items-start justify-between gap-4", className)}
    >
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

export { PageHeader }

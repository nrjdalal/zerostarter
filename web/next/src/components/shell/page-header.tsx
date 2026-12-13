import { cn } from "cn"
import type { ReactNode } from "react"

// The title/description/actions row for a protected page: owns the heading typography and spacing so pages never hand-roll the header layout.
export const PageHeader = ({
  title,
  description,
  actions,
  className,
}: {
  actions?: ReactNode
  className?: string
  description?: ReactNode
  title: ReactNode
}) => {
  return (
    <div
      className={cn("mb-6 flex items-start justify-between gap-4", className)}
      data-slot="page-header"
    >
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}

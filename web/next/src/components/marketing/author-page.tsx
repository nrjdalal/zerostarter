import { cn } from "cn"
import type { ComponentProps, ReactNode } from "react"

import { caveat } from "@/lib/marketing/fonts"

export const linkClass = "border-border hover:border-ring border-b transition-colors"

export const ExternalLink = ({ className = linkClass, ...props }: ComponentProps<"a">) => (
  <a target="_blank" rel="noopener noreferrer" className={className} {...props} />
)

export const Section = ({ title, children }: { title: string; children: ReactNode }) => {
  const id = title.replaceAll(" ", "-")
  return (
    <section aria-labelledby={id} className="space-y-8">
      <h2
        id={id}
        className={cn(caveat.className, "text-3xl font-bold tracking-wide text-muted-foreground")}
      >
        {title}
      </h2>
      {children}
    </section>
  )
}

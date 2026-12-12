import { cn } from "cn"

import { config } from "@/lib/config"

export const VersionLabel = ({ className }: { className?: string }) => {
  return (
    <span className={cn("text-xs text-muted-foreground", className)}>v{config.app.version}</span>
  )
}

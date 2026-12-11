"use client"

import { CopyButton } from "@/components/common/copy-button"
import { ShikiRegion } from "@/components/marketing/shiki-region"

// `html` is server-highlighted by shiki; `code` is the same source kept raw so it can be copied.
export const CodeWindow = ({
  label,
  html,
  code,
}: {
  label: string
  html: string
  code: string
}) => {
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border bg-card text-left">
      <div className="flex items-center gap-2 border-b bg-card py-2.5 pr-2 pl-4">
        <span className="font-mono text-xs text-muted-foreground">{label}</span>
        <span className="ml-auto">
          <CopyButton value={code} label={label} className="-my-1.5" />
        </span>
      </div>
      <ShikiRegion html={html} label={label} className="[&_pre]:leading-relaxed!" />
    </div>
  )
}

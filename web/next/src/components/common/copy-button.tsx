"use client"

import { RiCheckLine, RiFileCopyLine } from "@remixicon/react"
import { useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { copyToClipboard } from "@/lib/clipboard"

export const CopyButton = ({
  className,
  label,
  value,
}: {
  className?: string
  label: string
  value: string | (() => Promise<string>)
}) => {
  const [copied, setCopied] = useState(false)
  const [pending, setPending] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const copy = async () => {
    clearTimeout(timer.current)
    setCopied(false)
    setPending(true)
    try {
      if (!(await copyToClipboard(typeof value === "string" ? value : await value()))) return
      setCopied(true)
      timer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.add({ title: "Copy failed", type: "error" })
    } finally {
      setPending(false)
    }
  }

  const name = copied ? "Copied" : `Copy ${label}`

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            onClick={copy}
            disabled={pending}
            focusableWhenDisabled
            className={className}
            aria-label={name}
          />
        }
      >
        {copied ? <RiCheckLine className="text-success" /> : <RiFileCopyLine />}
      </TooltipTrigger>
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  )
}

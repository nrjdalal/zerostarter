"use client"

import { RiCheckLine, RiFileCopyLine } from "@remixicon/react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { copyToClipboard } from "@/lib/clipboard"

interface CopyAsMarkdownProps {
  url: string
}

export function CopyAsMarkdown({ url }: CopyAsMarkdownProps) {
  const [copied, setCopied] = useState(false)
  const [loading, setLoading] = useState(false)

  const handleCopy = async () => {
    try {
      setLoading(true)

      const llmsUrl = url.replace(/^\/docs/, "/llms.txt/docs")

      const response = await fetch(llmsUrl)
      if (!response.ok) {
        throw new Error("Failed to fetch markdown")
      }

      const markdown = await response.text()

      if (!(await copyToClipboard(markdown))) return
      setCopied(true)

      setTimeout(() => {
        setCopied(false)
      }, 2000)
    } catch {
      toast.add({ title: "Failed to copy markdown", type: "error" })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={handleCopy}
            disabled={loading}
            className="ml-1 size-8"
            aria-label="Copy as markdown"
          />
        }
      >
        {copied ? <RiCheckLine className="size-4" /> : <RiFileCopyLine className="size-4" />}
      </TooltipTrigger>
      <TooltipContent>{copied ? "Copied as markdown" : "Copy as markdown"}</TooltipContent>
    </Tooltip>
  )
}

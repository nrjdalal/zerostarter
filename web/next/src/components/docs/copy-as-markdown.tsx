"use client"

import { CopyButton } from "@/components/common/copy-button"

export const CopyAsMarkdown = ({ url }: { url: string }) => {
  const markdown = async () => {
    const response = await fetch(url.replace(/^\/docs/, "/llms.txt/docs"))
    if (!response.ok) throw new Error("Failed to fetch markdown")
    return response.text()
  }

  return <CopyButton value={markdown} label="page as markdown" className="ml-1" />
}

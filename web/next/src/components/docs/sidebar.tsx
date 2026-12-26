"use client"

import { env } from "@packages/env/web-next-client"
import { RiExternalLinkLine, RiSearchLine } from "@remixicon/react"
import type { DefaultSearchDialogProps } from "fumadocs-ui/components/dialog/search-default"
import { useCallback, useEffect, useState } from "react"

import { useSidebarClose } from "@/components/shell/sidebar-nav"
import { VersionLabel } from "@/components/shell/version-label"
import { Button } from "@/components/ui/button"
import { Kbd } from "@/components/ui/kbd"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { toast } from "@/components/ui/toast"
import { CANNOT_OPEN } from "@/lib/open-lazy"

export const DocsFooter = () => {
  if (env.NEXT_PUBLIC_USERJOT_URL) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            render={
              <a href={env.NEXT_PUBLIC_USERJOT_URL} target="_blank" rel="noopener noreferrer" />
            }
          >
            <span>Feedback</span>
            <RiExternalLinkLine className="size-4 text-muted-foreground" />
            <VersionLabel className="ml-auto" />
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    )
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <VersionLabel className="block px-2 py-1.5" />
      </SidebarMenuItem>
    </SidebarMenu>
  )
}

const isMacPlatform = (): boolean => {
  return typeof window !== "undefined" && window.navigator.userAgent.includes("Mac")
}

const MetaOrControl = () => {
  const [key, setKey] = useState<string | null>(null)
  useEffect(() => {
    setKey(isMacPlatform() ? "⌘" : "Ctrl")
  }, [])
  return key ?? "⌘"
}

const loadSearchDialog = () => import("fumadocs-ui/components/dialog/search-default")

export const DocsSearchDialog = (props: DefaultSearchDialogProps) => {
  const { onOpenChange, open } = props
  const [dialog, setDialog] = useState<Awaited<ReturnType<typeof loadSearchDialog>>>()

  // WHY: fumadocs holds the open state and hands it down, so the load follows it here, not a click
  useEffect(() => {
    loadSearchDialog().then(setDialog, () => {
      if (!open) return
      onOpenChange(false)
      toast.add({ title: CANNOT_OPEN, type: "error" })
    })
  }, [onOpenChange, open])

  return dialog && <dialog.default {...props} />
}

export const DocsSearch = () => {
  const { isMobile } = useSidebar()
  const handleSearchTrigger = useSidebarClose()

  const handleClick = useCallback(() => {
    handleSearchTrigger()
    // Dispatch keyboard event for fumadocs to catch
    const isMac = isMacPlatform()
    const event = new KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      code: "KeyK",
      ctrlKey: !isMac,
      key: "k",
      metaKey: isMac,
    })
    document.dispatchEvent(event)
  }, [handleSearchTrigger])

  useEffect(() => {
    const hotKey = [
      {
        key: (e: KeyboardEvent) => e.metaKey || e.ctrlKey,
      },
      {
        key: "k",
      },
    ]

    const handleKeyDown = (e: KeyboardEvent) => {
      if (hotKey.every((v) => (typeof v.key === "string" ? e.key === v.key : v.key(e)))) {
        const target = e.target as HTMLElement
        if (
          target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA"
        ) {
          return
        }

        handleSearchTrigger()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => {
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [handleSearchTrigger])

  return (
    <Button
      variant="outline"
      aria-haspopup="dialog"
      onClick={handleClick}
      className="w-full justify-start font-normal text-muted-foreground shadow-none"
    >
      <RiSearchLine />
      Search
      {!isMobile && (
        <span className="ml-auto flex items-center gap-1">
          <Kbd>
            <MetaOrControl />
          </Kbd>
          <Kbd>K</Kbd>
        </span>
      )}
    </Button>
  )
}

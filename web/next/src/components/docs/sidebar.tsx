"use client"

import { env } from "@packages/env/web-next-client"
import { RiExternalLinkLine, RiSearchLine } from "@remixicon/react"
import { cn } from "cn"
import Link from "next/link"
import { useCallback, useEffect, useState } from "react"

import { useSidebarClose } from "@/components/shell/sidebar-nav"
import { VersionLabel } from "@/components/shell/version-label"
import { Kbd } from "@/components/ui/kbd"
import {
  SidebarInput,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"

export const DocsFooter = () => {
  if (env.NEXT_PUBLIC_USERJOT_URL) {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            render={
              <Link href={env.NEXT_PUBLIC_USERJOT_URL} target="_blank" rel="noopener noreferrer" />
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
    <div className="relative">
      <RiSearchLine className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" />
      <SidebarInput
        placeholder="Search"
        onClick={handleClick}
        readOnly
        className={cn("cursor-default pl-8", isMobile ? "pr-3" : "pr-20")}
      />
      {!isMobile && (
        <div className="pointer-events-none absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
          <Kbd>
            <MetaOrControl />
          </Kbd>
          <Kbd>K</Kbd>
        </div>
      )}
    </div>
  )
}

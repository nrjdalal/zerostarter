"use client"

import { RiErrorWarningLine } from "@remixicon/react"
import { createContext, use } from "react"

import { ForesightLink } from "@/components/common/foresight-link"
import { useSidebarClose } from "@/components/shell/sidebar-nav"
import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"

// WHY: what the layout last read, which Settings compares with its own newer read.
export const PendingDeletionContext = createContext(false)

export const PendingDeletion = () => {
  const close = useSidebarClose()
  if (!use(PendingDeletionContext)) return null

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className="bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive active:bg-destructive/20 active:text-destructive dark:bg-destructive/20 dark:hover:bg-destructive/30"
        tooltip="Account pending deletion"
        render={<ForesightLink href="/dashboard/user/settings" onClick={close} />}
      >
        <RiErrorWarningLine />
        <span>Account pending deletion</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

"use client"

import { usePathname } from "next/navigation"
import type { ComponentProps } from "react"

import { SidebarFloatingTrigger } from "@/components/shell/sidebar-floating-trigger"
import { Sidebar } from "@/components/ui/sidebar"
import { isDocsPath } from "@/lib/docs"

// The shell sidebar is an icon rail in the app, but offcanvas inside the docs area: icon-less doc trees don't collapse to a rail cleanly, whereas offcanvas hides fully and pairs with the floating edge tab.
export const SidebarAdaptive = ({ children, ...props }: ComponentProps<typeof Sidebar>) => {
  const collapsible = isDocsPath(usePathname()) ? "offcanvas" : "icon"

  return (
    <Sidebar collapsible={collapsible} {...props}>
      {children}
    </Sidebar>
  )
}

// WHY: the console's docs share the console's shell, so in app mode only the path tells the docs placement apart
export const SidebarAdaptiveTrigger = () => {
  return <SidebarFloatingTrigger docs={isDocsPath(usePathname())} />
}

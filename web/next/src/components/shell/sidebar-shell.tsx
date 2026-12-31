import { site } from "@packages/config/site"
import type { Route } from "next"
import { cookies } from "next/headers"
import type { ReactNode } from "react"

import { SidebarAdaptive, SidebarAdaptiveTrigger } from "@/components/shell/sidebar-adaptive"
import { SidebarFloatingTrigger } from "@/components/shell/sidebar-floating-trigger"
import { SidebarLink } from "@/components/shell/sidebar-nav"
import { Badge } from "@/components/ui/badge"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar"

const savedOpen = async () => {
  const sidebarStateCookie = (await cookies()).get("sidebar_state")?.value
  return sidebarStateCookie ? sidebarStateCookie === "true" : true
}

export const SidebarShell = async ({
  mode = "app",
  badge,
  homeHref = "/dashboard",
  header,
  nav,
  footer,
  children,
}: {
  mode?: "app" | "docs"
  badge?: string
  homeHref?: Route
  header?: ReactNode
  nav?: ReactNode
  footer: ReactNode
  children: ReactNode
}) => {
  // WHY: every docs page prerenders whole (ensureStatic), so docs mode opens by default instead of reading the open-state cookie, which would make each page dynamic
  const defaultOpen = mode === "docs" || (await savedOpen())
  if (mode === "docs") {
    return (
      <SidebarProvider defaultOpen={defaultOpen}>
        <Sidebar className="md:pt-12" collapsible="offcanvas">
          <SidebarHeader className="mt-2.5">{header}</SidebarHeader>
          <SidebarContent>{nav}</SidebarContent>
          <SidebarFooter className="border-t">{footer}</SidebarFooter>
          <SidebarRail />
        </Sidebar>
        <div>
          <SidebarFloatingTrigger docs />
          {children}
        </div>
      </SidebarProvider>
    )
  }

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <SidebarAdaptive role="navigation" aria-label={badge ?? "Dashboard"}>
        <SidebarHeader>
          <div className="flex items-center justify-between gap-2 group-data-[collapsible=icon]:mx-auto">
            <SidebarLink
              href={homeHref}
              className="flex items-center gap-2 px-1.5 py-2 font-bold group-data-[collapsible=icon]:hidden"
            >
              {site.name}
              {badge && (
                <Badge variant="secondary" className="text-xs">
                  {badge}
                </Badge>
              )}
            </SidebarLink>{" "}
            <SidebarTrigger variant="secondary" className="border bg-sidebar" />
          </div>
          {header}
        </SidebarHeader>
        <SidebarContent>{nav}</SidebarContent>
        <SidebarFooter>{footer}</SidebarFooter>
        <SidebarRail />
      </SidebarAdaptive>
      <main className="flex min-h-svh min-w-0 flex-1 flex-col outline-none" tabIndex={-1}>
        <SidebarAdaptiveTrigger />
        {children}
      </main>
    </SidebarProvider>
  )
}

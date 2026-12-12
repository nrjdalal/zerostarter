import { site } from "@packages/config/site"
import { cookies } from "next/headers"
import Link from "next/link"
import type { ReactNode } from "react"

import { SidebarAdaptive, SidebarAdaptiveTrigger } from "@/components/shell/sidebar-adaptive"
import { SidebarFloatingTrigger } from "@/components/shell/sidebar-floating-trigger"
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

// Shared collapsible sidebar shell used by the dashboard, console and docs layouts. Owns the sidebar chrome (provider, header brand, footer, rail) and, in app mode, the persisted open state; callers supply the badge, nav, and footer.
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
  homeHref?: string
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
        <main>
          <SidebarFloatingTrigger docs />
          {children}
        </main>
      </SidebarProvider>
    )
  }

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <SidebarAdaptive>
        <SidebarHeader>
          <div className="flex items-center justify-between gap-2 group-data-[collapsible=icon]:mx-auto">
            <Link
              href={homeHref}
              className="flex items-center gap-2 px-1.5 py-2 font-bold group-data-[collapsible=icon]:hidden"
            >
              {site.name}
              {badge && (
                <Badge variant="secondary" className="text-xs">
                  {badge}
                </Badge>
              )}
            </Link>{" "}
            <SidebarTrigger variant="secondary" className="border bg-sidebar" />
          </div>
          {header}
        </SidebarHeader>
        <SidebarContent>{nav}</SidebarContent>
        <SidebarFooter>{footer}</SidebarFooter>
        <SidebarRail />
      </SidebarAdaptive>
      <main className="flex min-h-svh min-w-0 flex-1 flex-col">
        <SidebarAdaptiveTrigger />
        {children}
      </main>
    </SidebarProvider>
  )
}

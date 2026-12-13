import { site } from "@packages/config/site"
import { cookies } from "next/headers"
import Link from "next/link"
import type { ReactNode } from "react"

import { SidebarAdaptive } from "@/components/shell/sidebar-adaptive"
import { SidebarFloatingTrigger } from "@/components/shell/sidebar-floating-trigger"
import { Badge } from "@/components/ui/badge"
import {
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar"

// Shared collapsible sidebar shell used by the dashboard and console layouts. Owns the sidebar chrome (provider, header brand, footer, rail) and the persisted open state; callers supply the badge, nav, and footer.
export const SidebarShell = async ({
  badge,
  homeHref = "/dashboard",
  header,
  nav,
  footer,
  children,
}: {
  badge?: string
  children: ReactNode
  footer: ReactNode
  header?: ReactNode
  homeHref?: string
  nav?: ReactNode
}) => {
  const cookieStore = await cookies()
  const sidebarStateCookie = cookieStore.get("sidebar_state")?.value
  const defaultOpen = sidebarStateCookie ? sidebarStateCookie === "true" : true

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <SidebarAdaptive>
        <SidebarHeader>
          <div className="flex items-center justify-between gap-2 group-data-[collapsible=icon]:mx-auto">
            <Link
              className="flex items-center gap-2 px-1.5 py-2 font-bold group-data-[collapsible=icon]:hidden"
              href={homeHref}
            >
              {site.name}
              {badge && (
                <Badge className="text-xs" variant="secondary">
                  {badge}
                </Badge>
              )}
            </Link>{" "}
            <SidebarTrigger className="border bg-sidebar" variant="secondary" />
          </div>
          {header}
        </SidebarHeader>
        <SidebarContent>{nav}</SidebarContent>
        <SidebarFooter>{footer}</SidebarFooter>
        <SidebarRail />
      </SidebarAdaptive>
      <main className="flex min-h-svh min-w-0 flex-1 flex-col">
        <SidebarFloatingTrigger />
        {children}
      </main>
    </SidebarProvider>
  )
}

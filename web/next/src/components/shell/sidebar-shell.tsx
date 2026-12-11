import { site } from "@packages/config/site"
import { cn } from "cn"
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
import { Skeleton } from "@/components/ui/skeleton"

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
  homeHref?: string
  header?: ReactNode
  nav?: ReactNode
  footer: ReactNode
  children: ReactNode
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
        <SidebarFloatingTrigger />
        {children}
      </main>
    </SidebarProvider>
  )
}

export const SidebarShellSkeleton = ({
  badge,
  homeHref,
}: {
  badge?: string
  homeHref?: string
}) => {
  return (
    <SidebarShell
      badge={badge}
      homeHref={homeHref}
      header={<Skeleton className="h-12 w-full" />}
      nav={
        <div className="flex flex-col gap-2 p-2">
          {["w-1/2", "w-2/3", "w-3/4"].map((width) => (
            <Skeleton key={width} className={cn("h-6", width)} />
          ))}
        </div>
      }
      footer={<Skeleton className="h-12 w-full" />}
    >
      {null}
    </SidebarShell>
  )
}

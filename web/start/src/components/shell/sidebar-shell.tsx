import { site } from "@packages/config/site"

import { Link } from "@/components/common/foresight-link"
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

// Shared collapsible sidebar shell used by the dashboard and console layouts. Owns the sidebar chrome (provider, header brand, footer, rail); callers supply the badge, nav, footer, and the persisted open state.
export function SidebarShell({
  badge,
  defaultOpen,
  homeHref = "/dashboard",
  header,
  nav,
  footer,
  children,
}: {
  badge?: string
  defaultOpen?: boolean
  homeHref?: string
  header?: React.ReactNode
  nav?: React.ReactNode
  footer: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <SidebarAdaptive>
        <SidebarHeader>
          <div className="flex items-center justify-between gap-2 group-data-[collapsible=icon]:mx-auto">
            <Link
              to={homeHref}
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

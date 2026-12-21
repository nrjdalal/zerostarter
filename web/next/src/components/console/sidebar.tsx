"use client"

import { roleAtLeast } from "@packages/auth/access"
import { features } from "@packages/config/site"
import { RiDashboardLine } from "@remixicon/react"
import type { User } from "better-auth/types"
import { usePathname } from "next/navigation"

import { useConsoleRole } from "@/components/console/role"
import { DocsSearch } from "@/components/docs/sidebar"
import { SidebarNav, SidebarNavMenu } from "@/components/shell/sidebar-nav"
import { SidebarUserMenu } from "@/components/shell/sidebar-user-menu"
import { SidebarMenu } from "@/components/ui/sidebar"
import type { NavGroup } from "@/lib/nav"
import { routes } from "@/lib/routes"

export const ConsoleHeader = () => {
  const pathname = usePathname()
  const isDocs = pathname ? pathname.startsWith("/console/docs") : false

  return (
    <>
      {!isDocs && (
        <SidebarNavMenu items={[{ title: "Dashboard", icon: RiDashboardLine, url: "/console" }]} />
      )}
      {isDocs && (
        <div className="group-data-[collapsible=icon]:hidden">
          <DocsSearch />
        </div>
      )}
    </>
  )
}

export const ConsoleNav = ({ docsGroups }: { docsGroups: NavGroup[] }) => {
  // Read before any early return below: React.use tolerates a conditional call, but this reads as a hook and the first useState added inside it would break a docs -> users navigation.
  const { role } = useConsoleRole()
  const pathname = usePathname()

  if (pathname?.startsWith("/console/docs")) {
    return <SidebarNav groups={docsGroups} />
  }

  const groups: NavGroup[] = []
  for (const { title, feature, nav, path, role: rung } of routes) {
    if (!nav || (rung && !roleAtLeast(role, rung)) || (feature && !features[feature])) continue
    const item = { title, exact: false, icon: nav.icon, url: path }
    const group = groups.find(({ label }) => label === nav.group)
    if (group) group.items.push(item)
    else groups.push({ items: [item], label: nav.group })
  }
  if (groups.length === 0) return null

  return <SidebarNav groups={groups} />
}

export const ConsoleFooter = ({ user }: { user: User }) => {
  return (
    <SidebarMenu>
      <SidebarUserMenu user={user} area="console" />
    </SidebarMenu>
  )
}

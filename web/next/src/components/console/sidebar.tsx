"use client"

import { ACCESS_ROLE, roleAtLeast } from "@packages/auth/access"
import type { ConsoleRole } from "@packages/auth/access"
import { features } from "@packages/config/site"
import {
  RiBookLine,
  RiDashboardLine,
  RiGroupLine,
  RiHistoryLine,
  RiMailLine,
  RiShieldKeyholeLine,
} from "@remixicon/react"
import type { User } from "better-auth/types"
import type { Route } from "next"
import { usePathname } from "next/navigation"

import { useConsoleRole } from "@/components/console/role"
import { DocsSearch } from "@/components/docs/sidebar"
import { SidebarNav, SidebarNavMenu } from "@/components/shell/sidebar-nav"
import { SidebarUserMenu } from "@/components/shell/sidebar-user-menu"
import { SidebarMenu } from "@/components/ui/sidebar"
import { isNavItem } from "@/lib/nav"
import type { NavGroup } from "@/lib/nav"

const navGroups: (NavGroup & { minRole?: ConsoleRole })[] = [
  {
    items: [
      {
        title: "Documentation",
        exact: false,
        feature: "internalDocs",
        icon: RiBookLine,
        url: "/console/docs" as Route,
      },
    ],
    label: "Getting Started",
  },
  {
    items: [
      {
        title: "Users",
        exact: false,
        icon: RiGroupLine,
        url: "/console/users",
      },
      {
        title: "Allowlist",
        exact: false,
        feature: "allowlist",
        icon: RiShieldKeyholeLine,
        url: "/console/allowlist",
      },
    ],
    label: "Access",
    // Who may reach the console and what they may do there is an admin concern; a member's console is the shell and the docs. Hiding is cosmetic, so both pages and the API enforce the same line.
    minRole: ACCESS_ROLE,
  },
  {
    items: [
      {
        title: "Signups",
        exact: false,
        feature: "waitlist",
        icon: RiMailLine,
        url: "/console/waitlist",
      },
    ],
    label: "Waitlist",
    // Addresses of people who asked to be told, so it sits behind the same rung as the pages that show a member's address. Its own group rather than a third Access item: nobody listed here has access to anything.
    minRole: ACCESS_ROLE,
  },
  {
    items: [
      {
        title: "Activity",
        exact: false,
        icon: RiHistoryLine,
        url: "/console/activity",
      },
    ],
    label: "History",
    // Names who changed whose account, so it sits behind the same rung as the changes themselves.
    minRole: ACCESS_ROLE,
  },
]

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

  const groups = navGroups
    .filter((group) => !group.minRole || roleAtLeast(role, group.minRole))
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !isNavItem(item) || !item.feature || features[item.feature],
      ),
    }))
    .filter((group) => group.items.length > 0)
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

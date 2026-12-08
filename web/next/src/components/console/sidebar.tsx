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
import type { RemixiconComponentType } from "@remixicon/react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { useConsoleRole } from "@/components/console/role"
import { SidebarDocsNav, SidebarDocsSearch } from "@/components/docs/sidebar"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import type { NavGroup } from "@/lib/docs"
import { isActive } from "@/lib/utils"

type ConsoleNavItem = {
  // omit for an exact match (isActive's own default); false also matches child paths
  exact?: boolean
  feature?: keyof typeof features
  icon: RemixiconComponentType
  title: string
  url: string
}

const navGroups: { items: ConsoleNavItem[]; label: string; minRole?: ConsoleRole }[] = [
  {
    items: [
      {
        title: "Documentation",
        exact: false,
        feature: "internalDocs",
        icon: RiBookLine,
        url: "/console/docs",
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

export const SidebarConsoleHeader = () => {
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()
  const close = () => {
    if (isMobile) setOpenMobile(false)
  }
  const isDocs = pathname ? pathname.startsWith("/console/docs") : false

  return (
    <>
      {!isDocs && (
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={isActive(pathname, "/console")}
              tooltip="Dashboard"
              className="data-active:font-normal"
              render={<Link href="/console" onClick={close} />}
            >
              <RiDashboardLine />
              <span>Dashboard</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      )}
      {isDocs && (
        <div className="group-data-[collapsible=icon]:hidden">
          <SidebarDocsSearch />
        </div>
      )}
    </>
  )
}

export const SidebarConsoleNav = ({ docsGroups }: { docsGroups: NavGroup[] }) => {
  // Read before any early return below: React.use tolerates a conditional call, but this reads as a hook and the first useState added inside it would break a docs -> users navigation.
  const { role } = useConsoleRole()
  const pathname = usePathname()
  const { isMobile, setOpenMobile } = useSidebar()
  const close = () => {
    if (isMobile) setOpenMobile(false)
  }

  if (pathname?.startsWith("/console/docs")) {
    return <SidebarDocsNav groups={docsGroups} />
  }

  const groups = navGroups
    .filter((group) => !group.minRole || roleAtLeast(role, group.minRole))
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.feature || features[item.feature]),
    }))
    .filter((group) => group.items.length > 0)
  if (groups.length === 0) return null

  return (
    <>
      {groups.map((group) => (
        <SidebarGroup key={group.label}>
          <SidebarGroupLabel className="pl-2.5">{group.label}</SidebarGroupLabel>
          <SidebarMenu className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item.url, { exact: item.exact })

              return (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton
                    isActive={active}
                    tooltip={item.title}
                    className="data-active:font-normal"
                    render={<Link href={item.url} onClick={close} />}
                  >
                    <item.icon />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </>
  )
}

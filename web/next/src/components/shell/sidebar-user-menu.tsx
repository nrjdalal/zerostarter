"use client"

import { env } from "@packages/env/web-next-client"
import {
  RiDashboardLine,
  RiExternalLinkLine,
  RiHome4Line,
  RiLogoutBoxLine,
  RiMessage2Line,
  RiSettings3Line,
  RiTerminalBoxLine,
} from "@remixicon/react"
import type { User } from "better-auth/types"
import Link from "next/link"

import { SidebarDropdownMenu } from "@/components/shell/sidebar-dropdown-menu"
import { useSidebarClose } from "@/components/shell/sidebar-nav"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { SidebarMenuItem } from "@/components/ui/sidebar"
import { useLogOut } from "@/hooks/use-log-out"

const getInitials = (name: string) => {
  const words = name.trim().split(/\s+/)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

// Shared sidebar user dropdown. Used by every sidebar footer so the menu and `getInitials` live in one place.
export const SidebarUserMenu = ({ user, area }: { user: User; area?: "dashboard" | "console" }) => {
  const close = useSidebarClose()
  const { isLoggingOut, logOut } = useLogOut()
  const shown = user.name || user.email

  const crossLink =
    area === "dashboard"
      ? { href: "/console" as const, icon: <RiTerminalBoxLine />, label: "Console" }
      : area === "console"
        ? { href: "/dashboard" as const, icon: <RiDashboardLine />, label: "Dashboard" }
        : null

  const avatar = (
    <Avatar className="size-8 rounded-md after:hidden">
      <AvatarImage src={user.image ?? ""} alt={shown} className="rounded-md" />
      <AvatarFallback className="rounded-md">{getInitials(shown)}</AvatarFallback>
    </Avatar>
  )
  const identity = { leading: avatar, primary: shown, secondary: user.name && user.email }

  return (
    <SidebarMenuItem>
      <SidebarDropdownMenu
        trigger={identity}
        tooltip={shown}
        header={identity}
        align="end"
        mobileSide="top"
      >
        {/* The sidebar brand stays inside the app, so this is the one way back to the landing page. */}
        <DropdownMenuItem render={<Link href="/" onClick={close} />}>
          <RiHome4Line />
          Home
        </DropdownMenuItem>
        {crossLink && (
          <DropdownMenuItem render={<Link href={crossLink.href} onClick={close} />}>
            {crossLink.icon}
            {crossLink.label}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {/* WHY: the page is the person's own account in the dashboard, and in the console "Settings" reads as the site's */}
        {area !== "console" && (
          <DropdownMenuItem render={<Link href="/dashboard/user/settings" onClick={close} />}>
            <RiSettings3Line />
            Settings
          </DropdownMenuItem>
        )}
        {env.NEXT_PUBLIC_USERJOT_URL && (
          <DropdownMenuItem
            render={
              <a href={env.NEXT_PUBLIC_USERJOT_URL} target="_blank" rel="noopener noreferrer" />
            }
          >
            <RiMessage2Line />
            Feedback
            <RiExternalLinkLine className="ml-auto size-4 text-muted-foreground" />
          </DropdownMenuItem>
        )}
        <DropdownMenuItem disabled={isLoggingOut} onClick={logOut}>
          <RiLogoutBoxLine />
          Log out
        </DropdownMenuItem>
      </SidebarDropdownMenu>
    </SidebarMenuItem>
  )
}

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
import { useState } from "react"

import { SidebarDropdownMenu } from "@/components/shell/sidebar-dropdown-menu"
import { useSidebarClose } from "@/components/shell/sidebar-nav"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { SidebarMenuItem } from "@/components/ui/sidebar"
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth/client"
import { forgetOrgName } from "@/lib/auth/org-name"
import { errorText, STILL_SIGNED_IN } from "@/lib/error-text"

const getInitials = (name: string) => {
  const words = name.trim().split(/\s+/)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

// Shared sidebar user dropdown. Used by every sidebar footer so the menu and `getInitials` live in one place.
export const SidebarUserMenu = ({ user, area }: { user: User; area?: "dashboard" | "console" }) => {
  const close = useSidebarClose()
  const [signingOut, setSigningOut] = useState(false)

  const crossLink =
    area === "dashboard"
      ? { href: "/console" as const, icon: <RiTerminalBoxLine />, label: "Console" }
      : area === "console"
        ? { href: "/dashboard" as const, icon: <RiDashboardLine />, label: "Dashboard" }
        : null

  const avatar = (
    <Avatar className="size-8 rounded-md after:hidden">
      <AvatarImage src={user.image ?? ""} alt={user.name} className="rounded-md" />
      <AvatarFallback className="rounded-md">{getInitials(user.name)}</AvatarFallback>
    </Avatar>
  )
  const identity = { leading: avatar, primary: user.name, secondary: user.email }

  return (
    <SidebarMenuItem>
      <SidebarDropdownMenu
        trigger={identity}
        tooltip={user.name}
        header={identity}
        align="end"
        mobileSide="top"
      >
        {/* The sidebar brand stays inside the app, so this is the one way back to the landing page. */}
        <DropdownMenuItem render={<Link href="/" className="cursor-pointer" onClick={close} />}>
          <RiHome4Line />
          Home
        </DropdownMenuItem>
        {crossLink && (
          <DropdownMenuItem
            render={<Link href={crossLink.href} className="cursor-pointer" onClick={close} />}
          >
            {crossLink.icon}
            {crossLink.label}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {/* WHY: the page is the person's own account in the dashboard, and in the console "Settings" reads as the site's */}
        {area !== "console" && (
          <DropdownMenuItem
            render={
              <Link href="/dashboard/user/settings" className="cursor-pointer" onClick={close} />
            }
          >
            <RiSettings3Line />
            Settings
          </DropdownMenuItem>
        )}
        {env.NEXT_PUBLIC_USERJOT_URL && (
          <DropdownMenuItem
            render={
              <a
                href={env.NEXT_PUBLIC_USERJOT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="cursor-pointer"
              />
            }
          >
            <RiMessage2Line />
            Feedback
            <RiExternalLinkLine className="ml-auto size-4 text-muted-foreground" />
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          disabled={signingOut}
          onClick={async () => {
            setSigningOut(true)
            const { data, error } = await authClient
              .signOut()
              .catch((error) => ({ data: null, error }))
            if (data) {
              forgetOrgName()
              return window.location.assign("/")
            }
            toast.add({
              title: errorText(error, STILL_SIGNED_IN),
              type: "error",
            })
            setSigningOut(false)
          }}
        >
          <RiLogoutBoxLine />
          Log out
        </DropdownMenuItem>
      </SidebarDropdownMenu>
    </SidebarMenuItem>
  )
}

"use client"

import { useForesight } from "@foresightjs/react"
import { features } from "@packages/config/site"
import { RiAddLine, RiBookLine, RiBuildingLine } from "@remixicon/react"
import type { User } from "better-auth/types"
import dynamic from "next/dynamic"
import Link from "next/link"
import { Suspense, useDeferredValue, useState } from "react"

import { SidebarDropdownMenu } from "@/components/shell/sidebar-dropdown-menu"
import { SidebarUserMenu } from "@/components/shell/sidebar-user-menu"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth/client"
import { config } from "@/lib/config"

type Organization = {
  id: string
  name: string
  slug: string
  logo?: string | null
}

const LAST_ORG_COOKIE = "last-active-org"
const COOKIE_MAX_AGE = 60 * 60 * 24 * 400

function setLastOrgId(userId: string, orgId: string) {
  document.cookie = `${LAST_ORG_COOKIE}_${userId}=${encodeURIComponent(orgId)}; path=/; max-age=${COOKIE_MAX_AGE}; SameSite=Lax`
}

const loadDialogCreateOrg = () =>
  import("@/components/dashboard/dialog-create-org").then((m) => m.DialogCreateOrg)
const DialogCreateOrg = dynamic(loadDialogCreateOrg)

export function SidebarOrgSwitcher() {
  const [createDialogOpen, setCreateDialogOpen] = useState<boolean>()
  const createDialogLoaded = useDeferredValue(createDialogOpen !== undefined)
  const [isOrgTransitioning, setIsOrgTransitioning] = useState(false)
  const { elementRef: warmCreateOrg } = useForesight<HTMLButtonElement>({
    callback: loadDialogCreateOrg,
    name: "create-org",
  })

  const { data: session } = authClient.useSession()
  const { data: orgs, refetch: refetchOrgs } = authClient.useListOrganizations()
  const {
    data: activeOrg,
    isPending: isPendingActiveOrg,
    refetch: refetchActiveOrg,
  } = authClient.useActiveOrganization()

  const handleSetActive = async (organizationId: string) => {
    try {
      setIsOrgTransitioning(true)
      await authClient.organization.setActive({ organizationId })
      if (session?.user.id) setLastOrgId(session.user.id, organizationId)
      await Promise.all([refetchOrgs(), refetchActiveOrg()])
    } catch (error) {
      console.error("Failed to set active organization", error)
      toast.add({ title: "Failed to switch organization", type: "error" })
    } finally {
      setIsOrgTransitioning(false)
    }
  }

  const organizations: Organization[] = orgs ?? []
  const isOrgLoading = isPendingActiveOrg || isOrgTransitioning

  return (
    <>
      <SidebarDropdownMenu
        triggerRef={warmCreateOrg}
        align="start"
        mobileSide="bottom"
        trigger={{
          leading: (
            <div className="flex aspect-square size-8 items-center justify-center rounded-md bg-sidebar-accent text-sidebar-accent-foreground">
              <RiBuildingLine className="size-4" />
            </div>
          ),
          primary: isOrgLoading ? "" : (activeOrg?.name ?? "Select Organization"),
          secondary: isOrgLoading ? "" : (activeOrg?.slug ?? "No organization selected"),
          secondaryClassName: "text-muted-foreground",
        }}
        header={{
          leading: (
            <div className="flex size-8 items-center justify-center rounded-md bg-sidebar-accent text-sidebar-accent-foreground">
              <RiBuildingLine className="size-4" />
            </div>
          ),
          primary: activeOrg?.name ?? "No organization",
          secondary: activeOrg?.slug ?? "Create one to get started",
          secondaryClassName: "text-muted-foreground",
        }}
      >
        {organizations
          .filter((org) => org.id !== activeOrg?.id)
          .map((org) => (
            <DropdownMenuItem
              key={org.id}
              disabled={isOrgTransitioning}
              onClick={() => handleSetActive(org.id)}
            >
              <RiBuildingLine />
              {org.name}
            </DropdownMenuItem>
          ))}
        <DropdownMenuItem disabled={isOrgTransitioning} onClick={() => setCreateDialogOpen(true)}>
          <RiAddLine />
          Create organization
        </DropdownMenuItem>
      </SidebarDropdownMenu>

      <Suspense>
        {createDialogLoaded && (
          <DialogCreateOrg
            onCreated={(organizationId) => {
              if (session?.user.id) setLastOrgId(session.user.id, organizationId)
              refetchOrgs()
              refetchActiveOrg()
            }}
            open={createDialogOpen ?? false}
            setOpen={setCreateDialogOpen}
            setIsOrgTransitioning={setIsOrgTransitioning}
          />
        )}
      </Suspense>
    </>
  )
}

export function SidebarDashboardFooter({
  user,
  canAccessConsole,
}: {
  user: User
  canAccessConsole: boolean
}) {
  const { isMobile, setOpenMobile } = useSidebar()
  const close = () => {
    if (isMobile) setOpenMobile(false)
  }
  return (
    <SidebarMenu className="space-y-1.5">
      {features.docs && (
        <SidebarMenuItem>
          <SidebarMenuButton render={<Link href="/docs" onClick={close} />}>
            <RiBookLine />
            <span>Documentation</span>
            <span className="ml-auto text-xs text-muted-foreground">v{config.app.version}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      )}
      <SidebarUserMenu user={user} area={canAccessConsole ? "dashboard" : undefined} />
    </SidebarMenu>
  )
}

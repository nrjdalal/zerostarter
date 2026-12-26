"use client"

import { useForesight } from "@foresightjs/react"
import { features } from "@packages/config/site"
import { RiAddLine, RiBookLine, RiBuildingLine } from "@remixicon/react"
import { useQuery } from "@tanstack/react-query"
import type { User } from "better-auth/types"
import type { Route } from "next"
import { useState } from "react"

import { ForesightLink } from "@/components/common/foresight-link"
import { SidebarDropdownMenu } from "@/components/shell/sidebar-dropdown-menu"
import { useSidebarClose } from "@/components/shell/sidebar-nav"
import { SidebarUserMenu } from "@/components/shell/sidebar-user-menu"
import { VersionLabel } from "@/components/shell/version-label"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth/client"

type Organization = {
  id: string
  name: string
  slug: string
  logo?: string | null
}

const LAST_ORG_COOKIE = "last-active-org"
const COOKIE_MAX_AGE = 60 * 60 * 24 * 400

const setLastOrgId = (userId: string, orgId: string) => {
  document.cookie = `${LAST_ORG_COOKIE}_${userId}=${encodeURIComponent(orgId)}; path=/; max-age=${COOKIE_MAX_AGE}; SameSite=Lax`
}

const readLastOrgId = (userId: string) => {
  const name = `${LAST_ORG_COOKIE}_${userId}`
  const pair = document.cookie.split("; ").find((cookie) => cookie.startsWith(`${name}=`))
  return pair && decodeURIComponent(pair.slice(name.length + 1))
}

const clearStaleLastOrgId = (userId: string, orgs: { id: string }[]) => {
  const saved = readLastOrgId(userId)
  if (!saved || orgs.some((org) => org.id === saved)) return false
  document.cookie = `${LAST_ORG_COOKIE}_${userId}=; path=/; max-age=0; SameSite=Lax`
  return true
}

const loadCreateOrgDialog = () => import("@/components/dashboard/create-org-dialog")

export const OrgSwitcher = ({ initialOrg }: { initialOrg?: Organization }) => {
  const [createDialog, setCreateDialog] =
    useState<Awaited<ReturnType<typeof loadCreateOrgDialog>>>()
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [orgTransitioning, setOrgTransitioning] = useState(false)
  const { elementRef: warmCreateOrg } = useForesight<HTMLButtonElement>({
    name: "create-org",
    callback: loadCreateOrgDialog,
  })

  const { data: session } = authClient.useSession()
  const { data: orgs, refetch: refetchOrgs } = authClient.useListOrganizations()
  const {
    data: activeOrg,
    isPending: isPendingActiveOrg,
    refetch: refetchActiveOrg,
  } = authClient.useActiveOrganization()

  // WHY: the server restores the saved org after sign-in wrote the session cookie cache, so the client re-reads the session past that cache once
  const { isFetching: isRefreshingSession } = useQuery({
    enabled: !!session && !session.session.activeOrganizationId,
    queryFn: async () => {
      if (!session || !readLastOrgId(session.user.id)) return false
      const { error } = await authClient.getSession({ query: { disableCookieCache: true } })
      if (error) throw new Error(error.message)
      await refetchActiveOrg()
      return true
    },
    queryKey: ["restored-org", session?.user.id],
    staleTime: Infinity,
  })

  useQuery({
    enabled: !!session?.user.id && !!orgs,
    queryFn: () => !!session && !!orgs && clearStaleLastOrgId(session.user.id, orgs),
    queryKey: ["stale-last-org", session?.user.id, orgs?.map((org) => org.id)],
    staleTime: Infinity,
  })

  const handleSetActive = async (organizationId: string) => {
    try {
      setOrgTransitioning(true)
      const { error } = await authClient.organization.setActive({ organizationId })
      if (error) throw new Error(error.message)
      if (session?.user.id) setLastOrgId(session.user.id, organizationId)
      await Promise.all([refetchOrgs(), refetchActiveOrg()])
    } catch {
      toast.add({ title: "Failed to switch organization", type: "error" })
    } finally {
      setOrgTransitioning(false)
    }
  }

  const organizations: Organization[] = orgs ?? []
  const shownOrg = isPendingActiveOrg ? initialOrg : activeOrg
  const isOrgLoading =
    (isPendingActiveOrg && !initialOrg) || orgTransitioning || isRefreshingSession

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
          primary: isOrgLoading ? (
            <Spinner aria-label="Loading organization" />
          ) : (
            (shownOrg?.name ?? "Select Organization")
          ),
          secondary: isOrgLoading ? null : (shownOrg?.slug ?? "No organization selected"),
          secondaryClassName: "text-muted-foreground",
        }}
        tooltip={shownOrg?.name ?? "Select Organization"}
        header={{
          leading: (
            <div className="flex size-8 items-center justify-center rounded-md bg-sidebar-accent text-sidebar-accent-foreground">
              <RiBuildingLine className="size-4" />
            </div>
          ),
          primary: shownOrg?.name ?? "No organization",
          secondary: shownOrg?.slug ?? "Create one to get started",
          secondaryClassName: "text-muted-foreground",
        }}
      >
        {organizations
          .filter((org) => org.id !== shownOrg?.id)
          .map((org) => (
            <DropdownMenuItem
              key={org.id}
              disabled={orgTransitioning}
              onClick={() => handleSetActive(org.id)}
            >
              <RiBuildingLine />
              {org.name}
            </DropdownMenuItem>
          ))}
        <DropdownMenuItem
          disabled={orgTransitioning}
          onClick={() => {
            setCreateDialogOpen(true)
            loadCreateOrgDialog().then(setCreateDialog, () => {
              setCreateDialogOpen(false)
              toast.add({
                title: "Failed to load. Please try again, or reload the page.",
                type: "error",
              })
            })
          }}
        >
          <RiAddLine />
          Create organization
        </DropdownMenuItem>
      </SidebarDropdownMenu>

      {createDialog && (
        <createDialog.CreateOrgDialog
          onCreated={async (organizationId) => {
            if (session?.user.id) setLastOrgId(session.user.id, organizationId)
            await Promise.all([refetchOrgs(), refetchActiveOrg()])
          }}
          open={createDialogOpen}
          setOpen={setCreateDialogOpen}
          setOrgTransitioning={setOrgTransitioning}
        />
      )}
    </>
  )
}

export const DashboardFooter = ({
  user,
  canAccessConsole,
}: {
  user: User
  canAccessConsole: boolean
}) => {
  const close = useSidebarClose()
  return (
    <SidebarMenu className="space-y-1.5">
      {features.docs && (
        <SidebarMenuItem>
          <SidebarMenuButton
            tooltip="Documentation"
            render={<ForesightLink href={"/docs" as Route} onClick={close} />}
          >
            <RiBookLine />
            <span>Documentation</span>
            <VersionLabel className="ml-auto" />
          </SidebarMenuButton>
        </SidebarMenuItem>
      )}
      <SidebarUserMenu user={user} area={canAccessConsole ? "dashboard" : undefined} />
    </SidebarMenu>
  )
}

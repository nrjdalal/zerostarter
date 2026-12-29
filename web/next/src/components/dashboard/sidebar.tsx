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
import { toast } from "@/components/ui/toast"
import { authClient } from "@/lib/auth/client"
import { clearOrgName, writeOrgName } from "@/lib/auth/org-name"
import type { Org } from "@/lib/auth/org-name"
import { errorText } from "@/lib/error-text"
import { openLazy } from "@/lib/open-lazy"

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

const orgIcon = (
  <div className="flex aspect-square size-8 items-center justify-center rounded-md bg-sidebar-accent text-sidebar-accent-foreground">
    <RiBuildingLine className="size-4" />
  </div>
)

export const OrgSwitcher = ({ saved }: { saved?: Org }) => {
  const [createDialog, setCreateDialog] =
    useState<Awaited<ReturnType<typeof loadCreateOrgDialog>>>()
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [orgTransitioning, setOrgTransitioning] = useState(false)
  const { elementRef: warmCreateOrg } = useForesight<HTMLButtonElement>({
    name: "create-org",
    callback: loadCreateOrgDialog,
  })

  const {
    data: session,
    isPending: isPendingSession,
    isRefetching: isReadingSession,
    refetch: refetchSession,
  } = authClient.useSession()
  const {
    data: orgs,
    error: orgsError,
    isPending: isPendingOrgs,
    refetch: refetchOrgs,
  } = authClient.useListOrganizations()

  // WHY: a signed-out tab reads as pending again on each later read, and must not name the last person's organization again
  const [sessionRead, setSessionRead] = useState(false)
  if (!isPendingSession && !sessionRead) setSessionRead(true)
  const isFirstRead = isPendingSession && !sessionRead

  // WHY: the session is read again a moment after a switch or a create, so this names the active one until that read lands
  const [switched, setSwitched] = useState<{ organizationId: string; session: typeof session }>()
  // WHY: the server checked the saved one against the session it read, so its id stands in for that session's first read here
  const activeOrgId =
    switched?.session === session
      ? switched?.organizationId
      : isFirstRead
        ? saved?.id
        : session?.session.activeOrganizationId
  const listedOrg = orgs?.find((org) => org.id === activeOrgId)

  // WHY: the list stops at 100 and misses one joined elsewhere since it loaded, and this read also clears an active organization that the person has left
  const { data: unlistedOrg, isFetching: isFetchingUnlistedOrg } = useQuery({
    enabled: !!session && !!activeOrgId && !!orgs && !orgsError && !listedOrg && !orgTransitioning,
    queryFn: async () => (await authClient.organization.getFullOrganization()).data,
    queryKey: ["unlisted-org", activeOrgId],
    staleTime: Infinity,
  })
  // WHY: the name may be old, so it stands in until the list answers, and never after that: a list that failed reads as pending again on its next read
  const [orgsRead, setOrgsRead] = useState(false)
  if (!isPendingOrgs && !orgsRead) setOrgsRead(true)
  const savedOrg = !orgsRead && saved?.id === activeOrgId ? saved : undefined
  // WHY: a create answers with the new one, so its name shows while the list is read again, and while one that the list misses is read whole
  const [created, setCreated] = useState<Org>()
  const createdOrg =
    (orgTransitioning || isFetchingUnlistedOrg) && created?.id === activeOrgId ? created : undefined
  const activeOrg = listedOrg ?? unlistedOrg ?? savedOrg ?? createdOrg

  // WHY: the server restores the saved org after sign-in wrote the session cookie cache, so the client re-reads the session past that cache once
  const { isFetching: isRefreshingSession } = useQuery({
    enabled: !!session && !session.session.activeOrganizationId,
    queryFn: async () => {
      if (!session || !readLastOrgId(session.user.id)) return false
      const { error } = await authClient.getSession({ query: { disableCookieCache: true } })
      if (error) throw error
      await refetchSession()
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

  // WHY: a phone's closed sidebar misses a log out in another tab, so the session it kept saves no name until it is read again
  const [sessionChecked, setSessionChecked] = useState(false)
  if (isReadingSession && !sessionChecked) setSessionChecked(true)

  useQuery({
    enabled: !!session && !!orgs && sessionChecked && !isReadingSession,
    gcTime: 0,
    queryFn: () => {
      if (session && activeOrg) writeOrgName(session.session, activeOrg)
      else clearOrgName()
      return true
    },
    queryKey: ["org-name", session?.session.id, activeOrg?.id, activeOrg?.name, activeOrg?.slug],
    staleTime: Infinity,
  })

  const showSwitched = (organizationId: string) => {
    if (session?.user.id) setLastOrgId(session.user.id, organizationId)
    // WHY: a session read from before the server switched can still land and name an older one, so a new read stops it now; it also stands in for the auth client's own, 10 ms later
    authClient.$store.notify("$sessionSignal")
    setSwitched({ organizationId, session: authClient.$store.atoms.session!.get().data })
  }

  const handleSetActive = async (organizationId: string) => {
    try {
      setOrgTransitioning(true)
      const { error } = await authClient.organization.setActive({ organizationId })
      if (error) throw error
      showSwitched(organizationId)
    } catch (error) {
      toast.add({
        title: errorText(error, "Can't switch. Try again."),
        type: "error",
      })
    } finally {
      setOrgTransitioning(false)
    }
  }

  const organizations = orgs ?? []
  const isNameUnknown =
    !activeOrg &&
    (isFirstRead ||
      isRefreshingSession ||
      (!!activeOrgId && (isPendingOrgs || isFetchingUnlistedOrg || orgTransitioning)))
  const notLoaded = !activeOrg && orgsError && (
    <span className="block text-xs leading-tight whitespace-normal">
      Can't load. Reload the page.
    </span>
  )

  return (
    <>
      <SidebarDropdownMenu
        triggerRef={warmCreateOrg}
        align="start"
        mobileSide="bottom"
        trigger={{
          leading: orgIcon,
          primary: isNameUnknown ? (
            <span className="sr-only">Loading organization</span>
          ) : (
            notLoaded || (activeOrg?.name ?? "Select Organization")
          ),
          secondary:
            isNameUnknown || notLoaded ? null : (activeOrg?.slug ?? "No organization selected"),
          secondaryClassName: "text-muted-foreground",
        }}
        tooltip={activeOrg?.name ?? "Select Organization"}
        header={{
          leading: orgIcon,
          primary: notLoaded || (activeOrg?.name ?? "No organization"),
          secondary: notLoaded ? null : (activeOrg?.slug ?? "Create one to get started"),
          secondaryClassName: "text-muted-foreground",
        }}
      >
        {organizations
          .filter((org) => org.id !== activeOrg?.id)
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
          onClick={() => openLazy(loadCreateOrgDialog, setCreateDialog, setCreateDialogOpen)}
        >
          <RiAddLine />
          Create organization
        </DropdownMenuItem>
      </SidebarDropdownMenu>

      {createDialog && (
        <createDialog.CreateOrgDialog
          onCreated={async (organization) => {
            setCreated(organization)
            showSwitched(organization.id)
            await refetchOrgs()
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

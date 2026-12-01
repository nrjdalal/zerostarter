import { reachesConsole } from "@packages/auth/access"
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import { getCookie, getRequestHeaders } from "@tanstack/react-start/server"

import { DashboardFooter, OrgSwitcher } from "@/components/dashboard/sidebar"
import { SidebarShell } from "@/components/shell/sidebar-shell"
import { auth } from "@/lib/auth"
import { config } from "@/lib/config"

const getSession = createServerFn().handler(async () => {
  // Past the cookie cache, like the console's own gate. The Console cross-link is drawn from this, and the browser holds a session snapshot for the cache window, so a cached read leaves someone you just promoted unable to see the console they now have: the link is how they would find it, and /console already lets them in. Costs a session lookup on the API side of a round trip that happens anyway.
  const session = await auth.api.getSession({ disableCookieCache: true })

  if (!session?.user) throw redirect({ to: "/" })

  if (!session.session.activeOrganizationId) {
    const lastOrgId = getCookie(`last-active-org_${session.user.id}`)
    if (lastOrgId) {
      const url = `${config.api.internalUrl || config.api.url}/api/auth/organization/set-active`
      const reqHeaders = Object.fromEntries(getRequestHeaders().entries())
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { ...reqHeaders, "content-type": "application/json" },
          body: JSON.stringify({ organizationId: lastOrgId }),
        })
        if (!response.ok) {
          console.error(
            `failed to restore active organization: ${response.status} ${response.statusText}`,
          )
        }
      } catch (error) {
        console.error("failed to restore active organization", error)
      }
    }
  }

  return { defaultOpen: (getCookie("sidebar_state") || "true") === "true", user: session.user }
})

export const Route = createFileRoute("/_protected")({
  beforeLoad: () => getSession(),
  component: Layout,
  headers: () => ({ "Cache-Control": "private, no-store" }),
})

function Layout() {
  const { defaultOpen, user } = Route.useRouteContext()
  return (
    <SidebarShell
      defaultOpen={defaultOpen}
      header={<OrgSwitcher />}
      footer={<DashboardFooter user={user} canAccessConsole={reachesConsole(user)} />}
    >
      <Outlet />
    </SidebarShell>
  )
}

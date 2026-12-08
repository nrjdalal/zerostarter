import { reachesConsole } from "@packages/auth/access"
import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"
import type { ReactNode } from "react"

import { SidebarDashboardFooter, SidebarOrgSwitcher } from "@/components/dashboard/sidebar"
import { SidebarShell } from "@/components/shell/sidebar-shell"
import { apiUrl } from "@/lib/api/client"
import { auth } from "@/lib/auth"

const Layout = async ({ children }: { children: ReactNode }) => {
  // Past the cookie cache, like the console's own gate. The Console cross-link is drawn from this, and the browser holds a session snapshot for the cache window, so a cached read leaves someone you just promoted unable to see the console they now have: the link is how they would find it, and /console already lets them in. Costs a session lookup on the API side of a round trip that happens anyway.
  const session = await auth.api.getSession({ disableCookieCache: true })

  if (!session?.user) redirect("/")

  if (!session.session.activeOrganizationId) {
    const cookieStore = await cookies()
    const lastOrgId = cookieStore.get(`last-active-org_${session.user.id}`)?.value
    if (lastOrgId) {
      const url = `${apiUrl}/api/auth/organization/set-active`
      const reqHeaders = Object.fromEntries((await headers()).entries())
      try {
        const response = await fetch(url, {
          body: JSON.stringify({ organizationId: lastOrgId }),
          headers: { ...reqHeaders, "content-type": "application/json" },
          method: "POST",
        })
        if (!response.ok) {
          // oxlint-disable-next-line no-console
          console.error(
            `failed to restore active organization: ${response.status} ${response.statusText}`,
          )
        }
      } catch (error) {
        // oxlint-disable-next-line no-console
        console.error("failed to restore active organization", error)
      }
    }
  }

  return (
    <SidebarShell
      header={<SidebarOrgSwitcher />}
      footer={
        <SidebarDashboardFooter
          user={session.user}
          canAccessConsole={reachesConsole(session.user)}
        />
      }
    >
      {children}
    </SidebarShell>
  )
}

export default Layout

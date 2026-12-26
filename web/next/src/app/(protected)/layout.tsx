import { reachesConsole } from "@packages/auth/access"
import { features } from "@packages/config/site"
import { Suspense } from "react"
import type { ReactNode } from "react"

import { LoadingScreen } from "@/components/common/loading-screen"
import { DashboardFooter, OrgSwitcher } from "@/components/dashboard/sidebar"
import { SidebarShell } from "@/components/shell/sidebar-shell"
import { assertDashboardAccess, listOrganizations } from "@/lib/auth/dashboard"

// WHY: allowed to block, since the gate streams under its Suspense fallback and gets no instant shell of its own yet.
export const instant = false

const Layout = ({ children }: { children: ReactNode }) => {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Gate>{children}</Gate>
    </Suspense>
  )
}

const Gate = async ({ children }: { children: ReactNode }) => {
  const [session, organizations] = await Promise.all([
    assertDashboardAccess(),
    features.organizations ? listOrganizations() : undefined,
  ])
  const organization = organizations?.find((o) => o.id === session.session.activeOrganizationId)

  return (
    <SidebarShell
      header={features.organizations ? <OrgSwitcher initialOrg={organization} /> : undefined}
      footer={
        <DashboardFooter user={session.user} canAccessConsole={reachesConsole(session.user)} />
      }
    >
      {children}
    </SidebarShell>
  )
}

export default Layout

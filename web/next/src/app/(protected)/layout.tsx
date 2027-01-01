import { reachesConsole } from "@packages/auth/access"
import { features } from "@packages/config/site"
import { cookies } from "next/headers"
import { Suspense } from "react"
import type { ReactNode } from "react"

import { LoadingScreen } from "@/components/common/loading-screen"
import { PendingDeletionContext } from "@/components/dashboard/pending-deletion"
import { DashboardFooter, OrgSwitcher } from "@/components/dashboard/sidebar"
import { SidebarShell } from "@/components/shell/sidebar-shell"
import { assertDashboardAccess } from "@/lib/auth/dashboard"
import { SignedInPerson } from "@/lib/auth/open-tabs"
import { ORG_NAME_COOKIE, readOrgName } from "@/lib/auth/org-name"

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
  const session = await assertDashboardAccess()
  const saved = readOrgName((await cookies()).get(ORG_NAME_COOKIE)?.value, session.session)

  return (
    <PendingDeletionContext value={!!session.user.deleteAt}>
      <SidebarShell
        header={features.organizations ? <OrgSwitcher saved={saved} /> : undefined}
        footer={
          <DashboardFooter user={session.user} canAccessConsole={reachesConsole(session.user)} />
        }
      >
        <SignedInPerson id={session.user.id} />
        {children}
      </SidebarShell>
    </PendingDeletionContext>
  )
}

export default Layout

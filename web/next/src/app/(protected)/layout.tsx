import { reachesConsole } from "@packages/auth/access"
import { Suspense } from "react"
import type { ReactNode } from "react"

import { DashboardFooter, OrgSwitcher } from "@/components/dashboard/sidebar"
import { SidebarShell } from "@/components/shell/sidebar-shell"
import { assertDashboardAccess } from "@/lib/auth/dashboard"

// WHY: allowed to block, since the gate streams under its Suspense fallback and gets no instant shell of its own yet.
export const instant = false

const Layout = ({ children }: { children: ReactNode }) => {
  return (
    <Suspense fallback={null}>
      <Gate>{children}</Gate>
    </Suspense>
  )
}

const Gate = async ({ children }: { children: ReactNode }) => {
  const session = await assertDashboardAccess()

  return (
    <SidebarShell
      footer={
        <DashboardFooter canAccessConsole={reachesConsole(session.user)} user={session.user} />
      }
      header={<OrgSwitcher />}
    >
      {children}
    </SidebarShell>
  )
}

export default Layout

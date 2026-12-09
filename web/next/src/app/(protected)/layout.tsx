import { reachesConsole } from "@packages/auth/access"
import { Suspense } from "react"
import type { ReactNode } from "react"

import { SidebarDashboardFooter, SidebarOrgSwitcher } from "@/components/dashboard/sidebar"
import { SidebarShell } from "@/components/shell/sidebar-shell"
import { assertDashboardAccess } from "@/lib/auth/dashboard"

// WHY: allowed to block, since the gate streams under its Suspense fallback and gets no instant shell of its own yet.
export const instant = false

const Layout = ({ children }: { children: ReactNode }) => {
  return (
    <Suspense fallback={<SidebarShell footer={null}>{null}</SidebarShell>}>
      <Gate>{children}</Gate>
    </Suspense>
  )
}

const Gate = async ({ children }: { children: ReactNode }) => {
  const session = await assertDashboardAccess()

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

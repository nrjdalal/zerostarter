import { reachesConsole } from "@packages/auth/access"
import { Suspense } from "react"

import { DashboardFooter, OrgSwitcher } from "@/components/dashboard/sidebar"
import { SidebarShell } from "@/components/shell/sidebar-shell"
import { assertDashboardAccess } from "@/lib/auth/dashboard"

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <Suspense
          fallback={
            <SidebarShell footer={null} defaultOpen>
              {null}
            </SidebarShell>
          }
        >
          <SidebarShell footer={null}>{null}</SidebarShell>
        </Suspense>
      }
    >
      <Gate>{children}</Gate>
    </Suspense>
  )
}

async function Gate({ children }: { children: React.ReactNode }) {
  const session = await assertDashboardAccess()

  return (
    <SidebarShell
      header={<OrgSwitcher />}
      footer={
        <DashboardFooter user={session.user} canAccessConsole={reachesConsole(session.user)} />
      }
    >
      {children}
    </SidebarShell>
  )
}

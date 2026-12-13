import { consoleRole } from "@packages/auth/access"
import { assertConsoleAccess } from "@packages/auth/next"
import { site } from "@packages/config/site"
import type { Metadata } from "next"
import { Suspense } from "react"
import type { ReactNode } from "react"

import { ConsoleRoleProvider } from "@/components/console/role"
import { ConsoleHeader, ConsoleNav } from "@/components/console/sidebar"
import { SidebarShell } from "@/components/shell/sidebar-shell"
import { SidebarUserMenu } from "@/components/shell/sidebar-user-menu"
import { SidebarMenu } from "@/components/ui/sidebar"
import { resolveDocsNav } from "@/lib/docs"

// Allowed to block: the access check reads the session on every request and gets no shell of its own yet.
export const instant = false

export const metadata: Metadata = {
  title: { default: "Console", template: `%s | Console | ${site.name}` },
  robots: { follow: false, index: false },
}

const Layout = ({ children }: { children: ReactNode }) => {
  return (
    <Suspense fallback={null}>
      <Gate>{children}</Gate>
    </Suspense>
  )
}

const Gate = async ({ children }: { children: ReactNode }) => {
  // Gates the console shell. A layout renders beside its page, not before it, so every page and nested layout below asserts access itself too.
  const session = await assertConsoleAccess()

  return (
    // Wraps the whole shell, not just children: the nav decides which groups to show from this role, and a slot rendered outside the provider would fall back to the default and hide them.
    <ConsoleRoleProvider id={session.user.id} role={consoleRole(session.user.role)}>
      <SidebarShell
        badge="Console"
        homeHref="/console"
        header={<ConsoleHeader />}
        nav={<ConsoleNav docsGroups={resolveDocsNav("console")} />}
        footer={
          <SidebarMenu>
            <SidebarUserMenu user={session.user} area="console" />
          </SidebarMenu>
        }
      >
        {children}
      </SidebarShell>
    </ConsoleRoleProvider>
  )
}

export default Layout

import { consoleRole } from "@packages/auth/access"
import type { Metadata } from "next"
import type { ReactNode } from "react"

import { ConsoleRoleProvider } from "@/components/console/role"
import { SidebarConsoleHeader, SidebarConsoleNav } from "@/components/console/sidebar"
import { SidebarShell } from "@/components/shell/sidebar-shell"
import { SidebarUserMenu } from "@/components/shell/sidebar-user-menu"
import { SidebarMenu } from "@/components/ui/sidebar"
import { assertConsoleAccess } from "@/lib/auth/console"
import { resolveDocsNav } from "@/lib/docs"

// Force per-request rendering so the access check runs on every request and the console is never statically prerendered/cached for anonymous users.
export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  robots: { follow: false, index: false },
  title: "Console",
}

const Layout = async ({ children }: { children: ReactNode }) => {
  // Gates the console shell. A layout renders beside its page, not before it, so every page and nested layout below asserts access itself too.
  const session = await assertConsoleAccess()

  return (
    // Wraps the whole shell, not just children: the nav decides which groups to show from this role, and a slot rendered outside the provider would fall back to the default and hide them.
    <ConsoleRoleProvider id={session.user.id} role={consoleRole(session.user.role)}>
      <SidebarShell
        badge="Console"
        homeHref="/console"
        header={<SidebarConsoleHeader />}
        nav={<SidebarConsoleNav docsGroups={resolveDocsNav("console")} />}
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

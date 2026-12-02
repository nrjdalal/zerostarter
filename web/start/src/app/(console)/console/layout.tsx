import { consoleRole } from "@packages/auth/access"
import { site } from "@packages/config/site"
import { createFileRoute, Outlet } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import { getCookie } from "@tanstack/react-start/server"

import ConsoleError from "@/app/(console)/console/error"
import NotFound from "@/app/(console)/console/not-found"
import RootError from "@/app/error"
import { ConsoleRoleProvider } from "@/components/console/role"
import { ConsoleHeader, ConsoleNav } from "@/components/console/sidebar"
import { SidebarShell } from "@/components/shell/sidebar-shell"
import { SidebarUserMenu } from "@/components/shell/sidebar-user-menu"
import { SidebarMenu } from "@/components/ui/sidebar"
import { assertConsoleAccess } from "@/lib/auth/console"
import { resolveDocsNav } from "@/lib/docs"

const getSession = createServerFn().handler(async () => {
  // Single server-side gate for the entire /console area (every nested route).
  const session = await assertConsoleAccess()
  return {
    defaultOpen: (getCookie("sidebar_state") || "true") === "true",
    docsGroups: resolveDocsNav("console"),
    user: session.user,
  }
})

export const Route = createFileRoute("/(console)/console")({
  beforeLoad: () => getSession(),
  component: Layout,
  errorComponent: ({ error, reset }) =>
    Route.useRouteContext().user ? (
      <Layout>
        <ConsoleError error={error as Error} reset={reset} />
      </Layout>
    ) : (
      <RootError error={error as Error} reset={reset} />
    ),
  head: () => ({
    meta: [
      { title: `Console | ${site.name}` },
      { content: "noindex, nofollow", name: "robots" },
      { content: `Console | ${site.name}`, property: "og:title" },
      { content: `Console | ${site.name}`, name: "twitter:title" },
    ],
  }),
  headers: () => ({ "Cache-Control": "private, no-store" }),
  notFoundComponent: () => (
    <Layout>
      <NotFound />
    </Layout>
  ),
})

function Layout({ children = <Outlet /> }: { children?: React.ReactNode }) {
  const { defaultOpen, docsGroups, user } = Route.useRouteContext()
  return (
    // Wraps the whole shell, not just children: the nav decides which groups to show from this role, and a slot rendered outside the provider would fall back to the default and hide them.
    <ConsoleRoleProvider id={user.id} role={consoleRole(user.role)}>
      <SidebarShell
        badge="Console"
        defaultOpen={defaultOpen}
        homeHref="/console"
        header={<ConsoleHeader />}
        nav={<ConsoleNav docsGroups={docsGroups} />}
        footer={
          <SidebarMenu>
            <SidebarUserMenu user={user} area="console" />
          </SidebarMenu>
        }
      >
        {children}
      </SidebarShell>
    </ConsoleRoleProvider>
  )
}

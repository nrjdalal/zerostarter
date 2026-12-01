import { createFileRoute, Outlet } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import { useFumadocsLoader } from "fumadocs-core/source/client"
import { DocsLayout } from "fumadocs-ui/layouts/docs"
import { RootProvider } from "fumadocs-ui/provider/tanstack"

import { DocsFooter, DocsNav, DocsSearch } from "@/components/docs/sidebar"
import { SidebarFloatingTrigger } from "@/components/shell/sidebar-floating-trigger"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarProvider,
  SidebarRail,
} from "@/components/ui/sidebar"
import { contentSource } from "@/lib/content"
import { resolveDocsNav } from "@/lib/docs"
import { baseOptions } from "@/lib/fumadocs"

const docs = contentSource("docs")

const getTree = createServerFn().handler(async () => ({
  tree: await docs.source.serializePageTree(docs.tree()),
}))

export const Route = createFileRoute("/(content)/docs")({
  component: Layout,
  loader: () => getTree(),
  staleTime: Infinity,
})

function Layout() {
  const { tree } = useFumadocsLoader(Route.useLoaderData())
  return (
    <SidebarProvider>
      <Sidebar className="md:pt-12" collapsible="offcanvas">
        <SidebarHeader className="mt-2.5">
          <DocsSearch />
        </SidebarHeader>
        <SidebarContent>
          <DocsNav groups={resolveDocsNav("docs")} />
        </SidebarContent>
        <SidebarFooter className="border-t">
          <DocsFooter />
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <main>
        <SidebarFloatingTrigger />
        <RootProvider
          theme={{
            enabled: false,
          }}
        >
          <DocsLayout
            {...baseOptions()}
            nav={{ enabled: false }}
            sidebar={{ enabled: false }}
            tree={tree}
          >
            <Outlet />
          </DocsLayout>
        </RootProvider>
      </main>
    </SidebarProvider>
  )
}

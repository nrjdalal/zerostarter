import { createFileRoute, Outlet } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import { CompositeComponent, createCompositeComponent } from "@tanstack/react-start/rsc"
import { DocsLayout } from "fumadocs-ui/layouts/docs"
import { RootProvider } from "fumadocs-ui/provider/tanstack"

import NotFound from "@/app/(console)/console/not-found"
import { assertConsoleAccess } from "@/lib/auth/console"
import { contentSource } from "@/lib/content"
import { baseOptions } from "@/lib/fumadocs"

const consoleDocs = contentSource("console")

const getLayout = createServerFn().handler(async () => {
  await assertConsoleAccess()
  return createCompositeComponent(({ children }: { children?: React.ReactNode }) => (
    <main className="console-docs">
      <RootProvider
        theme={{
          enabled: false,
        }}
        search={{
          options: {
            api: "/api/console/search",
          },
        }}
      >
        <DocsLayout
          {...baseOptions()}
          nav={{ enabled: false }}
          sidebar={{ enabled: false }}
          tree={consoleDocs.tree()}
        >
          {children}
        </DocsLayout>
      </RootProvider>
    </main>
  ))
})

export const Route = createFileRoute("/(console)/console/docs")({
  component: Layout,
  loader: () => getLayout(),
  notFoundComponent: NotFound,
})

function Layout() {
  return (
    <CompositeComponent src={Route.useLoaderData()}>
      <Outlet />
    </CompositeComponent>
  )
}

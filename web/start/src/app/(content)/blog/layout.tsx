import { createFileRoute, Outlet } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import { CompositeComponent, createCompositeComponent } from "@tanstack/react-start/rsc"
import { DocsLayout } from "fumadocs-ui/layouts/docs"
import { RootProvider } from "fumadocs-ui/provider/tanstack"

import { contentSource } from "@/lib/content"
import { baseOptions } from "@/lib/fumadocs"

const blog = contentSource("blog")

const getLayout = createServerFn().handler(() =>
  createCompositeComponent(({ children }: { children?: React.ReactNode }) => (
    <main>
      <RootProvider
        theme={{
          enabled: false,
        }}
        search={{
          enabled: false,
        }}
      >
        <DocsLayout
          {...baseOptions()}
          nav={{ enabled: false }}
          sidebar={{ enabled: false }}
          tree={blog.tree()}
        >
          {children}
        </DocsLayout>
      </RootProvider>
    </main>
  )),
)

export const Route = createFileRoute("/(content)/blog")({
  component: Layout,
  loader: () => getLayout(),
})

function Layout() {
  return (
    <CompositeComponent src={Route.useLoaderData()}>
      <Outlet />
    </CompositeComponent>
  )
}

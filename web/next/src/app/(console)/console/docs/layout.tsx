import { assertConsoleAccess } from "@packages/auth/next"
import { DocsLayout } from "fumadocs-ui/layouts/docs"
import { RootProvider } from "fumadocs-ui/provider/next"
import type { ReactNode } from "react"

import { contentSource } from "@/lib/content"
import { baseOptions } from "@/lib/fumadocs"

const consoleDocs = contentSource("console")

const Layout = async ({ children }: { children: ReactNode }) => {
  await assertConsoleAccess()
  return (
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
  )
}

export default Layout

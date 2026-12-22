import type { ReactNode } from "react"

import { DocsSearchDialog } from "@/components/docs/sidebar"
import { assertConsoleAccess } from "@/lib/auth/console"
import { contentSource } from "@/lib/content"
import { ContentLayout } from "@/lib/fumadocs"

const consoleDocs = contentSource("console")

const Layout = async ({ children }: { children: ReactNode }) => {
  await assertConsoleAccess()
  return (
    <div className="console-docs">
      <ContentLayout
        source={consoleDocs}
        search={{ options: { api: "/api/console/search" }, SearchDialog: DocsSearchDialog }}
      >
        {children}
      </ContentLayout>
    </div>
  )
}

export default Layout

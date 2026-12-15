import { assertConsoleAccess } from "@packages/auth/next"
import type { ReactNode } from "react"

import { contentSource } from "@/lib/content"
import { ContentLayout } from "@/lib/fumadocs"

const consoleDocs = contentSource("console")

const Layout = async ({ children }: { children: ReactNode }) => {
  await assertConsoleAccess()
  return (
    <main className="console-docs">
      <ContentLayout source={consoleDocs} search={{ options: { api: "/api/console/search" } }}>
        {children}
      </ContentLayout>
    </main>
  )
}

export default Layout

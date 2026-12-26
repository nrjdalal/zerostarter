import { site } from "@packages/config/site"
import type { Metadata } from "next"
import type { ReactNode } from "react"

import { Navbar } from "@/components/common/navbar"
import { DocsFooter, DocsSearch, DocsSearchDialog } from "@/components/docs/sidebar"
import { SidebarNav } from "@/components/shell/sidebar-nav"
import { SidebarShell } from "@/components/shell/sidebar-shell"
import { contentSource } from "@/lib/content"
import { resolveDocsNav } from "@/lib/docs"
import { ContentLayout } from "@/lib/fumadocs"

const docs = contentSource("docs")

export const metadata: Metadata = {
  title: { default: "Docs", template: `%s | Docs | ${site.name}` },
}

const Layout = ({ children }: { children: ReactNode }) => {
  return (
    <>
      <Navbar active="/docs" />
      <SidebarShell
        mode="docs"
        header={<DocsSearch />}
        nav={<SidebarNav groups={resolveDocsNav("docs")} warm />}
        footer={<DocsFooter />}
      >
        <ContentLayout source={docs} search={{ SearchDialog: DocsSearchDialog }}>
          {children}
        </ContentLayout>
      </SidebarShell>
    </>
  )
}

export default Layout

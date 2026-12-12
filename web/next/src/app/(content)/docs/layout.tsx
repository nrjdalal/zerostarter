import { site } from "@packages/config/site"
import { DocsLayout } from "fumadocs-ui/layouts/docs"
import { RootProvider } from "fumadocs-ui/provider/next"
import type { Metadata } from "next"
import type { ReactNode } from "react"

import { DocsFooter, DocsSearch } from "@/components/docs/sidebar"
import { SidebarNav } from "@/components/shell/sidebar-nav"
import { SidebarShell } from "@/components/shell/sidebar-shell"
import { contentSource } from "@/lib/content"
import { resolveDocsNav } from "@/lib/docs"
import { baseOptions } from "@/lib/fumadocs"

const docs = contentSource("docs")

export const metadata: Metadata = {
  title: { default: "Docs", template: `%s | Docs | ${site.name}` },
}

const Layout = ({ children }: { children: ReactNode }) => {
  return (
    <SidebarShell
      mode="docs"
      header={<DocsSearch />}
      nav={<SidebarNav groups={resolveDocsNav("docs")} />}
      footer={<DocsFooter />}
    >
      <RootProvider
        theme={{
          enabled: false,
        }}
      >
        <DocsLayout
          {...baseOptions()}
          nav={{ enabled: false }}
          sidebar={{ enabled: false }}
          tree={docs.tree()}
        >
          {children}
        </DocsLayout>
      </RootProvider>
    </SidebarShell>
  )
}

export default Layout

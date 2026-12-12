import { cacheLife } from "next/cache"
import type { ReactNode } from "react"

import { Navbar } from "@/components/common/navbar"
import { contentSource } from "@/lib/content"
import { ContentLayout } from "@/lib/fumadocs"

const blog = contentSource("blog")

const Layout = async ({ children }: { children: ReactNode }) => {
  "use cache"
  cacheLife("blog")
  return (
    <>
      <Navbar active="/blog" />
      <main>
        <ContentLayout source={blog} search={{ enabled: false }}>
          {children}
        </ContentLayout>
      </main>
    </>
  )
}

export default Layout

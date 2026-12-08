import { site } from "@packages/config/site"
import { cacheLife } from "next/cache"

import { contentSource } from "@/lib/content"
import { renderOgImage } from "@/lib/og-image"

const blog = contentSource("blog")

export const generateStaticParams = () => {
  return blog.params()
}

export const GET = async (_req: Request, { params }: { params: Promise<{ slug?: string[] }> }) => {
  return renderOgImage(await options((await params).slug))
}

const options = async (slug: string[] | undefined) => {
  "use cache"
  cacheLife("blog")
  const page = blog.getPageOr404(slug)

  return {
    description: page.data.description || `Blog post from ${site.name}`,
    sectionName: "Blog",
    title: page.data.title || `${site.name} - Blog`,
  }
}

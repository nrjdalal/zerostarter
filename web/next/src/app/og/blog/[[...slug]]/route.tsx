import { site } from "@packages/config/site"
import { cacheLife } from "next/cache"

import { contentSource } from "@/lib/content"
import { renderOgImage } from "@/lib/og-image"

const blog = contentSource("blog")

export const generateStaticParams = () => {
  return blog.params()
}

export const GET = async (_req: Request, { params }: { params: Promise<{ slug?: string[] }> }) => {
  const image = await options((await params).slug)
  // WHY: Next drops the cache's lifetime when a route handler throws notFound(), so the 404 of a post with a later date would stay after that date.
  return image ? renderOgImage(image) : new Response(null, { status: 404 })
}

const options = async (slug: string[] | undefined) => {
  "use cache"
  cacheLife("blog")
  const page = blog.getPage(slug)
  if (!page) return null

  return {
    title: page.data.title || `${site.name} - Blog`,
    description: page.data.description || `Blog post from ${site.name}`,
    sectionName: "Blog",
  }
}

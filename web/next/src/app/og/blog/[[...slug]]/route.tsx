import { site } from "@packages/config/site"
import { cacheLife } from "next/cache"

import { contentSource } from "@/lib/content"
import { renderOgImage } from "@/lib/og-image"

const blog = contentSource("blog")

export function generateStaticParams() {
  return blog.params()
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug?: string[] }> }) {
  return renderOgImage(await options((await params).slug))
}

async function options(slug: string[] | undefined) {
  "use cache"
  cacheLife("blog")
  const page = blog.getPageOr404(slug)

  return {
    sectionName: "Blog",
    title: page.data.title || `${site.name} - Blog`,
    description: page.data.description || `Blog post from ${site.name}`,
  }
}

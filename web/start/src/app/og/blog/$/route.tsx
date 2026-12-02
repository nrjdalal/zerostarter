import { site } from "@packages/config/site"
import { createFileRoute } from "@tanstack/react-router"

import { contentSource } from "@/lib/content"
import { renderOgImage } from "@/lib/og-image"

const blog = contentSource("blog")

async function GET({ params }: { params: { _splat?: string } }) {
  const page = blog.getPageOr404(params._splat?.split("/"))

  return renderOgImage({
    sectionName: "Blog",
    title: page.data.title || `${site.name} - Blog`,
    description: page.data.description || `Blog post from ${site.name}`,
  })
}

export const Route = createFileRoute("/og/blog/$")({ server: { handlers: { GET } } })

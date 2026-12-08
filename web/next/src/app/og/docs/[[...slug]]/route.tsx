import { site } from "@packages/config/site"

import { contentSource } from "@/lib/content"
import { renderOgImage } from "@/lib/og-image"

export const dynamic = "force-static"

const docs = contentSource("docs")

export const GET = async (_req: Request, { params }: { params: Promise<{ slug?: string[] }> }) => {
  const { slug } = await params
  const page = docs.getPageOr404(slug)

  return renderOgImage({
    description: page.data.description || `Documentation for ${site.name}`,
    sectionName: "Documentation",
    title: page.data.title || `${site.name} - Documentation`,
  })
}

export const generateStaticParams = () => {
  return docs.params()
}

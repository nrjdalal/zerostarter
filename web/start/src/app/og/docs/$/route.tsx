import { site } from "@packages/config/site"
import { createFileRoute } from "@tanstack/react-router"

import { contentSource } from "@/lib/content"
import { renderOgImage } from "@/lib/og-image"

const docs = contentSource("docs")

async function GET({ params }: { params: { _splat?: string } }) {
  const page = docs.getPageOr404(params._splat?.split("/"))

  return renderOgImage({
    sectionName: "Documentation",
    title: page.data.title || `${site.name} - Documentation`,
    description: page.data.description || `Documentation for ${site.name}`,
  })
}

export const Route = createFileRoute("/og/docs/$")({ server: { handlers: { GET } } })

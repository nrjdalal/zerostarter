import { site } from "@packages/config/site"

import { renderOgImage } from "@/lib/og-image"

export function GET() {
  return renderOgImage({
    title: site.tagline,
    description: site.description,
  })
}

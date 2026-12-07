import { site } from "@packages/config/site"

import { renderOgImage } from "@/lib/og-image"

export function GET() {
  return renderOgImage({
    description: site.description,
    title: site.tagline,
  })
}

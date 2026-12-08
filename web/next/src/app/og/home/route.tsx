import { site } from "@packages/config/site"

import { renderOgImage } from "@/lib/og-image"

export const GET = () => {
  return renderOgImage({
    title: site.tagline,
    description: site.description,
  })
}

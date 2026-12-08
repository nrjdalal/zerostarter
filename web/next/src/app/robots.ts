import type { MetadataRoute } from "next"

import { config } from "@/lib/config"

const robots = (): MetadataRoute.Robots => {
  const baseUrl = config.app.url

  return {
    rules: [
      {
        allow: "/",
        disallow: ["/api/", "/console/", "/dashboard/"],
        userAgent: "*",
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}

export default robots

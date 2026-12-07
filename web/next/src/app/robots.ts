import { MetadataRoute } from "next"

import { config } from "@/lib/config"

const robots = (): MetadataRoute.Robots => {
  const baseUrl = config.app.url

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/console/", "/dashboard/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}

export default robots

import { createFileRoute } from "@tanstack/react-router"

import { config } from "@/lib/config"

function GET() {
  return new Response(
    `User-Agent: *
Allow: /
Disallow: /api/
Disallow: /console/
Disallow: /dashboard/

Sitemap: ${config.app.url}/sitemap.xml
`,
    {
      headers: {
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Content-Type": "text/plain",
      },
    },
  )
}

export const Route = createFileRoute("/robots.txt")({ server: { handlers: { GET } } })

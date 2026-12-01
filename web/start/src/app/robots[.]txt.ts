import { createFileRoute } from "@tanstack/react-router"

import { config } from "@/lib/config"

function GET() {
  const baseUrl = config.app.url

  return new Response(
    `User-Agent: *
Allow: /
Disallow: /api/
Disallow: /console/
Disallow: /dashboard/

Sitemap: ${baseUrl}/sitemap.xml
`,
    { headers: { "Content-Type": "text/plain" } },
  )
}

export const Route = createFileRoute("/robots.txt")({ server: { handlers: { GET } } })

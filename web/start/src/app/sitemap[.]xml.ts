import { createFileRoute } from "@tanstack/react-router"

import { getPublishedBlogPosts } from "@/lib/blog"
import { toBlogDate } from "@/lib/blog-policy"
import { config } from "@/lib/config"
import { contentSource } from "@/lib/content"

const docs = contentSource("docs")
const blog = contentSource("blog")

function GET() {
  const baseUrl = config.app.url

  const staticRoutes = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 1,
    },
  ]

  // Docs pages (empty when the docs feature is off)
  const docsRoutes = docs.pages().map((page) => ({
    url: `${baseUrl}${page.url}`,
    lastModified: new Date(),
    changeFrequency: "weekly" as const,
    priority: 0.9,
  }))

  // Blog pages: gate on the seam's `enabled`, but read through getPublishedBlogPosts() (not pages()) for its narrowed `publishedAt: string`, which lastModified needs. Empty when the blog feature is off.
  const blogRoutes = blog.enabled
    ? getPublishedBlogPosts().map((page) => ({
        url: `${baseUrl}${page.url}`,
        lastModified: toBlogDate(page.data.updatedAt ?? page.data.publishedAt),
        changeFrequency: "monthly" as const,
        priority: 0.9,
      }))
    : []

  const allPages = [...staticRoutes, ...docsRoutes, ...blogRoutes]
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allPages
  .sort((a, b) => a.url.localeCompare(b.url))
  .map(
    (page) => `<url>
<loc>${page.url}</loc>
<lastmod>${page.lastModified.toISOString()}</lastmod>
<changefreq>${page.changeFrequency}</changefreq>
<priority>${page.priority}</priority>
</url>
`,
  )
  .join("")}</urlset>
`,
    {
      headers: {
        "Cache-Control": "s-maxage=60, stale-while-revalidate=31535940",
        "Content-Type": "application/xml",
      },
    },
  )
}

export const Route = createFileRoute("/sitemap.xml")({ server: { handlers: { GET } } })

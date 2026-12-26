import type { MetadataRoute } from "next"
import { cacheLife } from "next/cache"

import { getPublishedBlogPosts } from "@/lib/blog"
import { toBlogDate } from "@/lib/blog-policy"
import { config } from "@/lib/config"
import { contentSource } from "@/lib/content"

const docs = contentSource("docs")
const blog = contentSource("blog")

const sitemap = async (): Promise<MetadataRoute.Sitemap> => {
  "use cache"
  cacheLife("blog")
  const baseUrl = config.app.url

  // WHY: a docs page and the home hold no date of their own, and the time of this run would tell a search engine that they just changed
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      changeFrequency: "weekly" as const,
      priority: 1,
      url: baseUrl,
    },
  ]

  // Docs pages (empty when the docs feature is off)
  const docsRoutes: MetadataRoute.Sitemap = docs.pages().map((page) => ({
    changeFrequency: "weekly" as const,
    priority: 0.9,
    url: `${baseUrl}${page.url}`,
  }))

  // Blog pages: gate on the seam's `enabled`, but read through getPublishedBlogPosts() (not pages()) for its narrowed `publishedAt: string`, which lastModified needs. Empty when the blog feature is off.
  const blogRoutes: MetadataRoute.Sitemap = blog.enabled
    ? getPublishedBlogPosts().map((page) => ({
        changeFrequency: "monthly" as const,
        lastModified: toBlogDate(page.data.updatedAt ?? page.data.publishedAt),
        priority: 0.9,
        url: `${baseUrl}${page.url}`,
      }))
    : []

  const allPages = [...staticRoutes, ...docsRoutes, ...blogRoutes]
  return allPages.sort((a, b) => a.url.localeCompare(b.url))
}

export default sitemap

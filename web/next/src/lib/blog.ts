import type { Folder, Node, Root } from "fumadocs-core/page-tree"

import { compareBlogPostPublishOrder, isBlogPostPublished } from "@/lib/blog-policy"
import type { BlogPostMeta } from "@/lib/blog-policy"
import { blogSource } from "@/lib/source"

type BlogPage = NonNullable<ReturnType<typeof blogSource.getPage>>
type PublishedBlogPage = BlogPage & {
  data: BlogPage["data"] & { publishedAt: string }
}

// Naming: "public" includes the /blog index plus published posts (routes, params, page tree); "published" is posts only, excluding the index (listings, sitemap, llms).
export const isBlogIndexPage = (page: BlogPage): boolean => {
  return page.url === "/blog"
}

const isPublishedBlogPost = (page: BlogPage, now = new Date()): page is PublishedBlogPage => {
  return !isBlogIndexPage(page) && isBlogPostPublished(page.data, now)
}

// The /blog index plus published posts; the publish gate contentSource("blog") applies.
export const isPublicBlogPage = (page: BlogPage, now = new Date()): boolean => {
  return isBlogIndexPage(page) || isPublishedBlogPost(page, now)
}

const toBlogPostMeta = (page: BlogPage): BlogPostMeta => {
  return {
    draft: page.data.draft,
    slug: page.slugs.join("/"),
    createdAt: page.data.createdAt,
    publishedAt: page.data.publishedAt,
  }
}

const compareBlogPosts = (a: BlogPage, b: BlogPage): number => {
  return compareBlogPostPublishOrder(toBlogPostMeta(a), toBlogPostMeta(b))
}

export const getPublishedBlogPosts = (now = new Date()): PublishedBlogPage[] => {
  return blogSource
    .getPages()
    .filter((page) => isPublishedBlogPost(page, now))
    .sort(compareBlogPosts)
}

export const generatePublicBlogParams = (now = new Date()) => {
  return blogSource.generateParams().filter((params) => {
    const page = blogSource.getPage(params.slug)
    return page ? isPublicBlogPage(page, now) : false
  })
}

const filterPublishedBlogNode = (node: Node, publishedUrls: Set<string>): Node | null => {
  if (node.type === "page") return publishedUrls.has(node.url) ? node : null
  if (node.type !== "folder") return node

  const children = node.children.flatMap((child) => {
    const filtered = filterPublishedBlogNode(child, publishedUrls)
    return filtered ? [filtered] : []
  })
  const index = node.index && publishedUrls.has(node.index.url) ? node.index : undefined

  if (!index && children.length === 0) return null
  if (index) return { ...node, children, index }

  const { index: _index, ...folder } = node
  return { ...folder, children } satisfies Folder
}

export const getPublicBlogPageTree = (now = new Date()): Root => {
  const tree = blogSource.getPageTree()
  const publishedUrls = new Set(
    blogSource
      .getPages()
      .filter((page) => isPublicBlogPage(page, now))
      .map((page) => page.url),
  )

  return {
    ...tree,
    children: tree.children.flatMap((child) => {
      const filtered = filterPublishedBlogNode(child, publishedUrls)
      return filtered ? [filtered] : []
    }),
    fallback: undefined,
  }
}

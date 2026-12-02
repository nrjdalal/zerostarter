import type { Metadata } from "next"
import { cacheLife } from "next/cache"

import { contentSource } from "@/lib/content"
import { generatePageMetadata, renderPageContent } from "@/lib/fumadocs"

const blog = contentSource("blog")

// Scheduling depends on params Next renders on demand: a scheduled post not prebuilt by generateStaticParams renders once published, and the blog cache profile (next.config.ts) refreshes cached surfaces within ~60s.
export function generateStaticParams() {
  return blog.params()
}

export default async function Page(props: { params: Promise<{ slug?: string[] }> }) {
  "use cache"
  cacheLife("blog")
  const { slug } = await props.params
  return renderPageContent(blog, blog.getPageOr404(slug))
}

export async function generateMetadata(props: {
  params: Promise<{ slug?: string[] }>
}): Promise<Metadata> {
  "use cache"
  cacheLife("blog")
  const { slug } = await props.params
  return generatePageMetadata(blog, blog.getPageOr404(slug))
}

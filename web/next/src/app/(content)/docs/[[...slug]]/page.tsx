import type { Metadata } from "next"

import { contentSource } from "@/lib/content"
import { generatePageMetadata, renderPageContent } from "@/lib/fumadocs"

const docs = contentSource("docs")

// An unlisted slug waits for its static render, so a missing page answers 404 rather than the App Shell under a 200.
export const ensureStatic = "navigation"

export default async function Page(props: { params: Promise<{ slug?: string[] }> }) {
  const { slug } = await props.params
  return renderPageContent(docs, docs.getPageOr404(slug))
}

export function generateStaticParams() {
  return docs.params()
}

export async function generateMetadata(props: {
  params: Promise<{ slug?: string[] }>
}): Promise<Metadata> {
  const { slug } = await props.params
  return generatePageMetadata(docs, docs.getPageOr404(slug))
}

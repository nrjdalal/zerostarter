import type { Metadata } from "next"

import { contentSource } from "@/lib/content"
import { generatePageMetadata, renderPageContent } from "@/lib/fumadocs"

const docs = contentSource("docs")

export const ensureStatic = "navigation"

// WHY: allowed to block, since the whole page body depends on the slug and a Suspense split would show an empty body when navigating between its pages.
export const instant = false

const Page = async (props: { params: Promise<{ slug?: string[] }> }) => {
  const { slug } = await props.params
  return renderPageContent(docs, docs.getPageOr404(slug))
}

export default Page

export const generateStaticParams = () => {
  return docs.params()
}

export const generateMetadata = async (props: {
  params: Promise<{ slug?: string[] }>
}): Promise<Metadata> => {
  const { slug } = await props.params
  return generatePageMetadata(docs, docs.getPageOr404(slug))
}

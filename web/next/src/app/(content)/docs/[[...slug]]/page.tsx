import type { Metadata } from "next"

import { contentSource } from "@/lib/content"
import { generatePageMetadata, renderPageContent } from "@/lib/fumadocs"

const docs = contentSource("docs")

export const ensureStatic = "navigation"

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

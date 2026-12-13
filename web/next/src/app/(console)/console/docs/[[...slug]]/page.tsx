import { assertConsoleAccess } from "@packages/auth/next"
import type { Metadata } from "next"

import { contentSource } from "@/lib/content"
import { generatePageMetadata, renderPageContent } from "@/lib/fumadocs"

const consoleDocs = contentSource("console")

// WHY: allowed to block, since the page awaits the session gate, and an authed area holds the current page until the next is ready rather than paint a fallback (design skill, Loading).
export const instant = false

const Page = async (props: { params: Promise<{ slug?: string[] }> }) => {
  await assertConsoleAccess()
  const { slug } = await props.params
  return renderPageContent(consoleDocs, consoleDocs.getPageOr404(slug))
}

export default Page

export const generateMetadata = async (props: {
  params: Promise<{ slug?: string[] }>
}): Promise<Metadata> => {
  // WHY: metadata renders beside the page, so it gates too, or a refused viewer would read a doc's title.
  await assertConsoleAccess()
  const { slug } = await props.params
  return generatePageMetadata(consoleDocs, consoleDocs.getPageOr404(slug))
}

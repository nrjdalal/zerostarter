import { assertConsoleAccess } from "@/lib/auth/console"
import { contentSource } from "@/lib/content"
import { renderPageContent } from "@/lib/fumadocs"

const consoleDocs = contentSource("console")

const Page = async (props: { params: Promise<{ slug?: string[] }> }) => {
  await assertConsoleAccess()
  const { slug } = await props.params
  return renderPageContent(consoleDocs, consoleDocs.getPageOr404(slug))
}

export default Page

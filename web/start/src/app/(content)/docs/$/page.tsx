import { createFileRoute } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import type browserCollections from "collections/browser"
import { createClientLoader } from "fumadocs-mdx/runtime/browser"

import { contentSource } from "@/lib/content"
import { generatePageMetadata, renderPageContent } from "@/lib/fumadocs"

const docs = contentSource("docs")

const getPage = createServerFn()
  .validator((slug: string[]) => slug)
  .handler(async ({ data: slug }) => {
    const page = docs.getPageOr404(slug)
    return { ...(await generatePageMetadata(docs, page)), path: page.path, url: page.url }
  })

const content = createClientLoader(
  import.meta.glob("./**/*.{mdx,md}", {
    base: "/content/docs",
    query: "?collection=docs",
  }) as (typeof browserCollections)["docs"]["raw"],
  {
    component: ({ default: body, frontmatter, toc }, { url }: { url: string }) =>
      renderPageContent({ kind: "docs" }, { data: { ...frontmatter, body, toc }, url }),
    id: "docs",
  },
)

export const Route = createFileRoute("/(content)/docs/$/")({
  component: Page,
  loader: async ({ params }) => {
    const page = await getPage({ data: params._splat?.split("/") ?? [] })
    await content.preload(page.path)
    return page
  },
  head: ({ loaderData }) => ({ meta: loaderData?.meta }),
})

function Page() {
  const { path, url } = Route.useLoaderData()
  return content.useContent(path, { url })
}

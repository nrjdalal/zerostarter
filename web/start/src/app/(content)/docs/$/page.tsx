import { createFileRoute } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import { renderServerComponent } from "@tanstack/react-start/rsc"

import { contentSource } from "@/lib/content"
import { generatePageMetadata, renderPageContent } from "@/lib/fumadocs"

const docs = contentSource("docs")

const getPage = createServerFn()
  .validator((slug: string[]) => slug)
  .handler(async ({ data: slug }) => {
    const page = docs.getPageOr404(slug)
    return {
      ...(await generatePageMetadata(docs, page)),
      content: await renderServerComponent(renderPageContent(docs, page)),
    }
  })

export const Route = createFileRoute("/(content)/docs/$/")({
  component: () => Route.useLoaderData().content,
  loader: ({ params }) => getPage({ data: params._splat?.split("/") ?? [] }),
  head: ({ loaderData }) => ({ meta: loaderData?.meta }),
})

import { createFileRoute } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import { renderServerComponent } from "@tanstack/react-start/rsc"

import { contentSource } from "@/lib/content"
import { generatePageMetadata, renderPageContent } from "@/lib/fumadocs"

const blog = contentSource("blog")

const getPage = createServerFn()
  .validator((slug: string[]) => slug)
  .handler(async ({ data: slug }) => {
    const page = blog.getPageOr404(slug)
    return {
      ...(await generatePageMetadata(blog, page)),
      content: await renderServerComponent(
        <>
          {page.data.tags?.map((tag) => (
            <meta key={tag} content={tag} property="article:tag" />
          ))}
          {renderPageContent(blog, page)}
        </>,
      ),
    }
  })

export const Route = createFileRoute("/(content)/blog/$/")({
  component: () => Route.useLoaderData().content,
  loader: ({ params }) => getPage({ data: params._splat?.split("/") ?? [] }),
  head: ({ loaderData }) => ({ meta: loaderData?.meta }),
  headers: () => ({ "Cache-Control": "s-maxage=60, stale-while-revalidate=31535940" }),
})

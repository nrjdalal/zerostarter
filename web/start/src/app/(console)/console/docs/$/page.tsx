import { createFileRoute } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import { renderServerComponent } from "@tanstack/react-start/rsc"

import { assertConsoleAccess } from "@/lib/auth/console"
import { contentSource } from "@/lib/content"
import { renderPageContent } from "@/lib/fumadocs"

const consoleDocs = contentSource("console")

const getPage = createServerFn()
  .validator((slug: string[]) => slug)
  .handler(async ({ data: slug }) => {
    await assertConsoleAccess()
    return renderServerComponent(renderPageContent(consoleDocs, consoleDocs.getPageOr404(slug)))
  })

export const Route = createFileRoute("/(console)/console/docs/$/")({
  component: () => Route.useLoaderData(),
  loader: ({ params }) => getPage({ data: params._splat?.split("/") ?? [] }),
})

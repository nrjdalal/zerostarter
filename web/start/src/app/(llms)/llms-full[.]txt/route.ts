import { site } from "@packages/config/site"
import { createFileRoute } from "@tanstack/react-router"

import docsMeta from "@/../content/docs/meta.json"
import { contentSource } from "@/lib/content"
import { getLLMText, llmTextHeaders, sortByMeta } from "@/lib/llms"

async function GET() {
  // pages() already applies each kind's feature gate and blog publish policy, returning [] when off.
  const pages = [
    ...sortByMeta(contentSource("docs").pages(), docsMeta.pages, "/docs"),
    ...contentSource("blog").pages(),
  ]

  const scanned = await Promise.all(pages.map(getLLMText))

  return new Response(
    `# ${site.name} – LLM Context File

> ${site.description}

${site.llmsFullPreamble}

---

${scanned.join("\n\n---\n\n")}`,
    {
      headers: {
        ...llmTextHeaders,
        "Cache-Control": "s-maxage=60, stale-while-revalidate=31535940",
      },
    },
  )
}

export const Route = createFileRoute("/(llms)/llms-full.txt")({ server: { handlers: { GET } } })

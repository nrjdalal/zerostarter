import { site } from "@packages/config/site"
import { cacheLife } from "next/cache"

import docsMeta from "@/../content/docs/meta.json"
import { contentSource } from "@/lib/content"
import { getLLMText, llmsFullPreamble, llmTextHeaders, sortByMeta } from "@/lib/llms"

export const GET = async () => {
  return new Response(await text(), { headers: llmTextHeaders })
}

const text = async () => {
  "use cache"
  cacheLife("blog")
  // pages() already applies each kind's feature gate and blog publish policy, returning [] when off.
  const pages = [
    ...sortByMeta(contentSource("docs").pages(), docsMeta.pages, "/docs"),
    ...contentSource("blog").pages(),
  ]

  const scanned = await Promise.all(pages.map(getLLMText))

  return `# ${site.name} – LLM Context File

> ${site.description}

${llmsFullPreamble}

---

${scanned.join("\n\n---\n\n")}`
}

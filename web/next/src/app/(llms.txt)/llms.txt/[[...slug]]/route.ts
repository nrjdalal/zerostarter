import { site } from "@packages/config/site"
import { cacheLife } from "next/cache"

import docsMeta from "@/../content/docs/meta.json"
import { config } from "@/lib/config"
import { contentSource } from "@/lib/content"
import { getLLMText, llmTextHeaders, sortByMeta } from "@/lib/llms"

const docs = contentSource("docs")
const blog = contentSource("blog")

const DOCS_FOOTER = `

---

> To find navigation and other pages in this documentation, fetch the llms.txt file at: ${config.app.url}/llms.txt`

export const GET = async (_req: Request, { params }: { params: Promise<{ slug?: string[] }> }) => {
  const body = await text((await params).slug)
  // WHY: Next drops the cache's lifetime when a route handler throws notFound(), so the 404 of a post with a later date would stay after that date.
  return body === null
    ? new Response(null, { status: 404 })
    : new Response(body, { headers: llmTextHeaders })
}

const text = async (slug: string[] | undefined) => {
  "use cache"
  cacheLife("blog")
  if (!slug || slug.length === 0) {
    const docsSection = docs.enabled
      ? `

## Documentation

> Complete documentation for ${site.name}

${sortByMeta(docs.pages(), docsMeta.pages, "/docs")
  .map((p) => `- [${p.data.title}](${config.app.url}${p.url}.md): ${p.data.description}`)
  .join("\n")}`
      : ""
    const blogSection = blog.enabled
      ? `

## Optional

- [Blog](${config.app.url}/blog.md): Latest articles and updates about ${site.name}`
      : ""

    return `# ${site.name}

> ${site.description}${docsSection}${blogSection}
`
  }

  const source = [blog, docs].find(({ kind }) => kind === slug[0])
  if (!source?.enabled) return null

  if (source === blog && slug.length === 1) {
    const blogIndex = blog
      .pages()
      .map((p) => `- [${p.data.title}](${config.app.url}${p.url}.md): ${p.data.description}`)
      .join("\n")

    return `# ${site.name}

> ${site.description}

## Blog

> Latest articles and updates about ${site.name}

${blogIndex}

## Optional

- [Documentation](${config.app.url}/llms.txt): Complete documentation for ${site.name}
`
  }

  const page = source.getPage(slug.slice(1))
  if (!page) return null

  const content = await getLLMText(page)
  return source === docs ? content + DOCS_FOOTER : content
}

export const generateStaticParams = () => {
  const indexParams = [{ slug: [] }]
  const docsParams = docs.params().map((p) => ({ slug: ["docs", ...p.slug] }))
  const blogParams = blog.params().map((p) => ({ slug: ["blog", ...p.slug] }))
  return [...indexParams, ...docsParams, ...blogParams]
}

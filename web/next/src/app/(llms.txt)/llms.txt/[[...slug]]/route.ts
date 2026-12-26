import { site } from "@packages/config/site"
import { cacheLife } from "next/cache"

import docsMeta from "@/../content/docs/meta.json"
import { config } from "@/lib/config"
import { contentSource } from "@/lib/content"
import { getLLMText, llmTextHeaders, sortByMeta } from "@/lib/llms"

const docs = contentSource("docs")
const blog = contentSource("blog")

const createPageResponse = async (page: Parameters<typeof getLLMText>[0], isDocs: boolean) => {
  const content = await getLLMText(page)

  const footer = isDocs
    ? `---

> To find navigation and other pages in this documentation, fetch the llms.txt file at: ${config.app.url}/llms.txt`
    : undefined

  return new Response(footer ? `${content}\n\n${footer}` : content, {
    headers: llmTextHeaders,
  })
}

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
  return (await respond(slug))?.text() ?? null
}

const respond = async (slug: string[] | undefined) => {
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

    return new Response(
      `# ${site.name}

> ${site.description}${docsSection}${blogSection}
`,
      {
        headers: llmTextHeaders,
      },
    )
  }

  const kind = slug[0] === "blog" ? "blog" : slug[0] === "docs" ? "docs" : null
  if (!kind) return null

  const source = kind === "blog" ? blog : docs
  if (!source.enabled) return null

  if (kind === "blog" && slug.length === 1) {
    const blogIndex = blog
      .pages()
      .map((p) => `- [${p.data.title}](${config.app.url}${p.url}.md): ${p.data.description}`)
      .join("\n")

    return new Response(
      `# ${site.name}

> ${site.description}

## Blog

> Latest articles and updates about ${site.name}

${blogIndex}

## Optional

- [Documentation](${config.app.url}/llms.txt): Complete documentation for ${site.name}
`,
      {
        headers: llmTextHeaders,
      },
    )
  }

  const pageSlug = slug.length === 1 ? [] : slug.slice(1)
  const page = source.getPage(pageSlug)
  return page && createPageResponse(page, kind === "docs")
}

export const generateStaticParams = () => {
  const indexParams = [{ slug: [] }]
  const docsParams = docs.params().map((p) => ({ slug: ["docs", ...p.slug] }))
  const blogParams = blog.params().map((p) => ({ slug: ["blog", ...p.slug] }))
  return [...indexParams, ...docsParams, ...blogParams]
}

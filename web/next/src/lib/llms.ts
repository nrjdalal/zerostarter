import { site } from "@packages/config/site"

import { config } from "@/lib/config"

import docsConfig from "../../docs.config"

// WHY: a project older than the text in docs.config.ts still holds its own in site.ts, and a sync leaves it there
export const { llmsFullPreamble = "" }: Record<string, unknown> = { ...site, ...docsConfig }

type LLMPage = {
  url: string
  data: {
    title?: string
    getText: (type: "processed" | "raw") => Promise<string>
  }
}

export const llmTextHeaders = {
  "Content-Type": "text/markdown; charset=utf-8",
} as const

// mdast escapes a character with a backslash or a hex reference (&#x20;), never a named or decimal one, so only the hex ones are decoded.
const decodeHexReferences = (text: string) =>
  text.replace(/&#x([0-9a-f]+);/gi, (ref, hex: string) => {
    const code = Number.parseInt(hex, 16)
    return code <= 0x10ffff ? String.fromCodePoint(code) : ref
  })

export const getLLMText = async (page: LLMPage) => {
  let body: string

  try {
    body = (await page.data.getText("processed")).trim()
  } catch {
    body = (await page.data.getText("raw")).trim()
  }

  // Fumadocs' processed markdown HTML-escapes some chars (e.g. a space at an emphasis edge -> &#x20;); decode so the LLM text is clean.
  body = decodeHexReferences(body)

  const pageTitle = page.data.title ?? page.url

  return `# [${pageTitle}](${config.app.url}${page.url})

${body}`
}

// Orders pages by an explicit slug list (from docs.config), slug derived by stripping baseUrl; pages not in the list fall to the end. Used by the llms.txt routes to match sidebar order.
export const sortByMeta = <T extends { url: string }>(
  pages: T[],
  order: string[],
  baseUrl: string,
): T[] => {
  const getSlug = (url: string) => url.replace(baseUrl, "").replace(/^\//, "") || "index"

  const positionMap = new Map<string, number>()
  order.forEach((slug, index) => positionMap.set(slug, index))

  return pages.toSorted((a, b) => {
    const slugA = getSlug(a.url)
    const slugB = getSlug(b.url)
    const posA = positionMap.get(slugA)
    const posB = positionMap.get(slugB)

    if (posA === undefined && posB === undefined) return 0
    if (posA === undefined) return 1
    if (posB === undefined) return -1

    return posA - posB
  })
}

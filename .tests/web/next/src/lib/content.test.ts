import { expect, mock, test } from "bun:test"

import { web } from "../../../../root"

const names = ["100%", "café", "plain-name", "two words", "नमस्ते-दुनिया"]
const files = names.map((title) => ({
  data: { title, publishedAt: "2026-01-01" },
  path: `${title}.mdx`,
  type: "page",
}))

// WHY: outside the bundler, fumadocs-mdx refuses to read the content folders, so these files stand in for them under the real loader.
const macro = web.resolve("fumadocs-mdx/macro")
const real = { ...(await import(macro)) }
mock.module(macro, () => ({
  ...real,
  defineDocs: () => ({ toFumadocsSource: () => ({ files }) }),
}))

const { contentSource } = await import("../../../../../web/next/src/lib/content")

const sources = (["blog", "console", "docs"] as const).map(contentSource).filter((s) => s.enabled)

test.each(sources.map((source) => [source.kind, source] as const))(
  "every %s page the build lists opens by its name, URL-encoded once as Next hands it over",
  (_kind, source) => {
    const opened = source
      .params()
      .map(({ slug }) => source.getPageOr404(slug.map(encodeURIComponent)).data.title)
    expect(opened.toSorted()).toEqual(names)
  },
)

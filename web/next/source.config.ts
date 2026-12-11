import { rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins"
import { pageSchema } from "fumadocs-core/source/schema"
import { defineConfig, defineDocs } from "fumadocs-mdx/config"
import { guessEmbeddedLanguages } from "shiki/core"
import { z } from "zod"

import { normalizeBlogTimestamp } from "@/lib/blog-policy"

// docs.config.ts owns these fields; the generator syncs them into each MDX, so the schema must accept them (label defaults to title).
const docsSchema = pageSchema.extend({
  label: z.string().optional(),
  slug: z.string().optional(),
})

const blogTimestampSchema = z
  .union([z.iso.date(), z.iso.datetime({ offset: true }), z.date()])
  .transform((value, ctx) => {
    const timestamp = normalizeBlogTimestamp(value)
    if (timestamp) return timestamp
    ctx.addIssue({
      code: "custom",
      message: "Expected YYYY-MM-DD or ISO datetime with timezone",
    })
    return z.NEVER
  })

// Blog posts own their own metadata in frontmatter; `publishedAt` drives publishing/order, and `draft` hides a post regardless of timestamps.
const blogSchema = pageSchema.extend({
  author: z.string().optional(),
  draft: z.boolean().optional(),
  tags: z.array(z.string()).optional(),
  createdAt: blogTimestampSchema,
  publishedAt: blogTimestampSchema.optional(),
  updatedAt: blogTimestampSchema.optional(),
})

export const docs = defineDocs({
  dir: "content/docs",
  docs: {
    postprocess: {
      includeProcessedMarkdown: true,
    },
    schema: docsSchema,
  },
})

export const blog = defineDocs({
  dir: "content/blog",
  docs: {
    postprocess: {
      includeProcessedMarkdown: true,
    },
    schema: blogSchema,
  },
})

// Private documentation for the /console admin area. Kept in a separate collection so it is never mixed into the public docs source, and is excluded from public search, sitemap, and llms.txt by construction.
export const consoleDocs = defineDocs({
  dir: "content/console/docs",
  docs: {
    postprocess: {
      includeProcessedMarkdown: true,
    },
    schema: docsSchema,
  },
})

export default defineConfig({
  mdxOptions: {
    // WHY: a build worker's first lines can pass Shiki's default 500 ms per-line limit, which leaves the rest of the line one light colour.
    rehypeCodeOptions: {
      tokenizeTimeLimit: 0,
      transformers: [
        ...(rehypeCodeDefaultOptions.transformers ?? []),
        // WHY: Shiki's markdown grammar leaves its fences' languages unloaded (embeddedLangsLazy), so each sample asks Fumadocs to load the languages its nested fences name.
        {
          name: "embedded-langs",
          _fd_prepare: async (code, { lang }) => guessEmbeddedLanguages(code, lang),
        },
      ],
    },
  },
})

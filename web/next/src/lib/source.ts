import { loader } from "fumadocs-core/source"
import { pageSchema } from "fumadocs-core/source/schema"
import { defineDocs } from "fumadocs-mdx/macro"

import { normalizeBlogTimestamp } from "@/lib/blog-policy"
import { z } from "@/lib/zod-content"

// WHY: docs.config.ts owns these fields; the generator syncs them into each MDX, so the schema must accept them (label defaults to title).
const docsSchema = z.extend(pageSchema, {
  label: z.optional(z.string()),
  slug: z.optional(z.string()),
})

const blogTimestampSchema = z.pipe(
  z.union([z.iso.date(), z.iso.datetime({ offset: true }), z.date()]),
  z.transform((value, ctx) => {
    const timestamp = normalizeBlogTimestamp(value)
    if (timestamp) return timestamp
    ctx.issues.push({
      code: "custom",
      input: value,
      message: "Expected YYYY-MM-DD or ISO datetime with timezone",
    })
    return z.NEVER
  }),
)

// WHY: blog posts own their own metadata in frontmatter; `publishedAt` drives publishing/order, and `draft` hides a post regardless of timestamps.
const blogSchema = z.extend(pageSchema, {
  author: z.optional(z.string()),
  draft: z.optional(z.boolean()),
  tags: z.optional(z.array(z.string())),
  createdAt: blogTimestampSchema,
  publishedAt: z.optional(blogTimestampSchema),
  updatedAt: z.optional(blogTimestampSchema),
})

const docs = defineDocs({
  dir: "content/docs",
  docs: {
    schema: docsSchema,
  },
})

const blog = defineDocs({
  dir: "content/blog",
  docs: {
    schema: blogSchema,
  },
})

// WHY: private documentation for the /console admin area. Kept in a separate collection so it is never mixed into the public docs source, and is excluded from public search, sitemap, and llms.txt by construction.
const consoleDocs = defineDocs({
  dir: "content/console/docs",
  docs: {
    schema: docsSchema,
  },
})

export const docsSource = loader({
  baseUrl: "/docs",
  source: docs.toFumadocsSource(),
})

export const blogSource = loader({
  baseUrl: "/blog",
  source: blog.toFumadocsSource(),
})

// Served only under the access-protected /console area. Intentionally not referenced by any public route (search, sitemap, llms.txt, og).
export const consoleSource = loader({
  baseUrl: "/console/docs",
  source: consoleDocs.toFumadocsSource(),
})

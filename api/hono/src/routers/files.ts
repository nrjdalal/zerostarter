import { AVATAR_KEY } from "@packages/auth"
import { FilesError } from "files-sdk"
import { Hono } from "hono"
import { describeRoute } from "hono-openapi"

import { notFoundErrorResponses } from "@/lib/error"
import { files } from "@/lib/storage"
import { createRateLimiter } from "@/middlewares"

// WHY: files-sdk calls any 404 NotFound, a missing bucket included, so the store's own code decides
const missingAsNull = (error: unknown) => {
  const code = error instanceof FilesError && (error.cause as { code?: string } | undefined)?.code
  if (code === "ENOENT" || code === "NoSuchKey") return null
  throw error
}

export const filesRouter = new Hono().get(
  "/avatars/:userId/:name",
  describeRoute({
    description: "Read a stored avatar. Public, and cacheable for good: a new upload has a new URL",
    parameters: [
      { name: "userId", example: "iO8PZYiiwR6e0o9XDtqyAmUemv1Pc8tc", in: "path" },
      { name: "name", example: "01a14c2e-9a1b-7000-8000-000000000000.webp", in: "path" },
    ],
    responses: {
      200: {
        content: {
          "image/webp": { example: "<bytes>", schema: { format: "binary", type: "string" } },
        },
        description: "OK",
      },
      ...notFoundErrorResponses,
    },
    tags: ["Files"],
  }),
  // WHY: a page of members loads many avatars at once, so they count apart from the API's budget
  createRateLimiter({ limit: 600 }),
  async (c) => {
    const key = `avatars/${c.req.param("userId")}/${c.req.param("name")}`
    const file = AVATAR_KEY.test(key) ? await files?.download(key).catch(missingAsNull) : null
    if (!file) return c.notFound()
    return c.body(file.stream(), 200, {
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Length": String(file.size),
      "Content-Type": "image/webp",
      // WHY: the web is another origin, and the default same-origin policy would block its <img>
      "Cross-Origin-Resource-Policy": "cross-origin",
      "X-Content-Type-Options": "nosniff",
    })
  },
)

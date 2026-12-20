import { auth, AVATAR_KEY, avatarKeyOf, FILES_PATH } from "@packages/auth"
import type { Session } from "@packages/auth"
import { MAX_AVATAR_BYTES } from "@packages/config/limits"
import { db, user as users } from "@packages/db"
import { env } from "@packages/env/api-hono"
import { files } from "@packages/storage"
import type { Files } from "@packages/storage"
import { randomUUIDv7 } from "bun"
import { eq } from "drizzle-orm"
import { Hono } from "hono"
import type { Context } from "hono"
import { describeRoute, resolver } from "hono-openapi"
import { bodyLimit } from "hono/body-limit"
import { z } from "zod"

import { toAvatar } from "@/lib/avatar"
import {
  ApiError,
  authErrorResponses,
  notFoundErrorResponses,
  payloadTooLargeErrorResponses,
  unsupportedMediaTypeErrorResponses,
  validated,
  validationErrorResponses,
} from "@/lib/error"
import { createRateLimiter, requireFeature } from "@/middlewares"

const avatarSchema = z.object({
  file: z.instanceof(File).meta({ example: "avatar.png", format: "binary", type: "string" }),
})

const imageResponse = (example: string | null) =>
  resolver(z.object({ data: z.object({ image: z.string().nullable().meta({ example }) }) }))

const avatarLimiter = createRateLimiter({
  getUserId: (c) => c.get("session")?.userId,
  limit: 10,
  windowMs: 10 * 60_000,
})

const currentImage = async (userId: string) => {
  const [row] = await db.select({ image: users.image }).from(users).where(eq(users.id, userId))
  return row?.image ?? null
}

// WHY: through Better Auth, not the table, so its cached session cookie carries the new image at once
const setImage = async (c: Context, image: string | null) => {
  const { headers } = await auth.api.updateUser({
    body: { image },
    headers: c.req.raw.headers,
    returnHeaders: true,
  })
  for (const cookie of headers.getSetCookie()) c.header("Set-Cookie", cookie, { append: true })
}

// WHY: a failed delete leaves a stray file, which must not turn the request's own outcome into another
const discard = (store: Files, key: string) =>
  store.delete(key).catch((error) => console.error("avatar delete failed:", key, error))

// WHY: only a key under the user's own folder, since a user can set their image to another's URL
const deleteOwnAvatar = async (store: Files, userId: string, image: string | null) => {
  const key = image && avatarKeyOf(image, env.HONO_APP_URL)
  if (key && key.startsWith(`avatars/${userId}/`)) await discard(store, key)
}

export const profileRouter = new Hono<{ Variables: Session }>()
  .use(
    "/avatar",
    requireFeature(() => files !== null),
  )
  .put(
    "/avatar",
    describeRoute({
      description:
        "Upload the current user's avatar: a JPEG, PNG, WebP, AVIF or GIF up to 4 MB, stored as a 256px WebP",
      tags: ["v1"],
      ...({
        "x-codeSamples": [
          {
            label: "hono/client",
            lang: "typescript",
            source: `import { apiClient, unwrap } from "@/lib/api/client"

const { data, error } = await unwrap(apiClient.v1.profile.avatar.$put({ form: { file } }))`,
          },
        ],
      } as object),
      responses: {
        200: {
          content: {
            "application/json": {
              schema: imageResponse("https://api.example.com/api/files/avatars/id/uuid.webp"),
            },
          },
          description: "OK",
        },
        ...authErrorResponses,
        ...notFoundErrorResponses,
        ...payloadTooLargeErrorResponses,
        ...unsupportedMediaTypeErrorResponses,
        ...validationErrorResponses,
      },
    }),
    avatarLimiter,
    bodyLimit({
      // WHY: the multipart framing comes on top of the file
      maxSize: MAX_AVATAR_BYTES + 64 * 1024,
      onError: () => {
        throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Payload Too Large")
      },
    }),
    validated("form", avatarSchema),
    async (c) => {
      const { file } = c.req.valid("form")
      if (file.size > MAX_AVATAR_BYTES) {
        throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Payload Too Large")
      }
      const avatar = await toAvatar(await file.bytes())
      if (!avatar) {
        throw new ApiError(
          415,
          "UNSUPPORTED_MEDIA_TYPE",
          "Not a JPEG, PNG, WebP, AVIF or GIF image",
        )
      }

      const store = files!
      const { id } = c.get("user")
      const previous = await currentImage(id)
      const key = `avatars/${id}/${randomUUIDv7()}.webp`
      if (!AVATAR_KEY.test(key)) throw new Error(`Unreadable avatar key: ${key}`)
      const image = new URL(`${FILES_PATH}${key}`, env.HONO_APP_URL).href

      await store.upload(key, avatar, { contentType: "image/webp" })
      try {
        await setImage(c, image)
      } catch (error) {
        await discard(store, key)
        throw error
      }
      await deleteOwnAvatar(store, id, previous)
      return c.json({ data: { image } })
    },
  )
  .delete(
    "/avatar",
    describeRoute({
      description: "Remove the current user's avatar",
      tags: ["v1"],
      ...({
        "x-codeSamples": [
          {
            label: "hono/client",
            lang: "typescript",
            source: `import { apiClient, unwrap } from "@/lib/api/client"

const { data, error } = await unwrap(apiClient.v1.profile.avatar.$delete())`,
          },
        ],
      } as object),
      responses: {
        200: {
          content: { "application/json": { schema: imageResponse(null) } },
          description: "OK",
        },
        ...authErrorResponses,
        ...notFoundErrorResponses,
      },
    }),
    avatarLimiter,
    async (c) => {
      const { id } = c.get("user")
      const previous = await currentImage(id)
      await setImage(c, null)
      await deleteOwnAvatar(files!, id, previous)
      return c.json({ data: { image: null } })
    },
  )

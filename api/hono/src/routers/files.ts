import type { Session } from "@packages/auth"
import { auth } from "@packages/auth"
import { FILE_PRESETS } from "@packages/config/files"
import type { FilePreset } from "@packages/config/files"
import { db, file as files, user as users } from "@packages/db"
import { FilesError, files as storage, objectKey, removeStored } from "@packages/files"
import { UNREADABLE_PICTURE } from "@packages/shared/errors"
import { and, eq } from "drizzle-orm"
import { Hono } from "hono"
import type { Context } from "hono"
import { describeRoute } from "hono-openapi"
import { accepts } from "hono/accepts"
import { bodyLimit } from "hono/body-limit"
import { z } from "zod"

import {
  ApiError,
  MESSAGES,
  notFoundErrorResponses,
  validated,
  validationErrorResponses,
} from "@/lib/error"
import { toPictures } from "@/lib/picture"
import { route } from "@/lib/route"
import { authMiddleware, createRateLimiter, requireFeature } from "@/middlewares"

// WHY: keyed by every preset, so a new one fails the type check until the spec lists it.
const PRESETS = { "user-avatar": "user-avatar" } as const satisfies { [P in FilePreset]: P }
const presets = Object.values(PRESETS)
const largest = Math.max(...presets.map((preset) => FILE_PRESETS[preset].maxSize))

const uploadSchema = z.object({
  file: z.file().meta({ example: "me.jpg" }),
  preset: z.enum(PRESETS).meta({ example: "user-avatar" }),
})

const fileId = z.object({
  id: z.uuid().meta({ example: "3f8b1c2e-9a1b-4d5e-8f70-1a2b3c4d5e6f" }),
})

const tooLarge = () => {
  throw new ApiError(413, "BAD_REQUEST", MESSAGES.tooLarge)
}

// WHY: the session cookie holds the user for 5 minutes, so it is written again with the new picture.
const refreshSessionCookie = async (c: Context) => {
  const { headers } = await auth.api.getSession({
    headers: c.req.raw.headers,
    query: { disableCookieCache: true },
    returnHeaders: true,
  })
  for (const cookie of headers.getSetCookie()) c.header("Set-Cookie", cookie, { append: true })
}

export const filesRouter = new Hono<{ Variables: Session }>()
  .use(requireFeature(() => storage !== null))
  .get(
    "/presets",
    ...route({
      description: "The presets a file can be uploaded under; 404 where no storage is set up",
      ok: z.object({ presets: z.array(z.enum(PRESETS)).meta({ example: presets }) }),
      tags: ["Files"],
    }),
    (c) => c.json({ data: { presets } }),
  )
  .get(
    "/:id",
    describeRoute({
      description: "Read a file by its id, as the best of its types that Accept allows",
      responses: {
        200: { description: "The file" },
        ...notFoundErrorResponses,
        ...validationErrorResponses,
      },
      tags: ["Files"],
    }),
    validated("param", fileId),
    async (c) => {
      const [row] = await db
        .select()
        .from(files)
        .where(eq(files.id, c.req.valid("param").id))
      if (!row) return c.notFound()
      const type = accepts(c, {
        default: row.mimeTypes.at(-1)!,
        header: "Accept",
        supports: row.mimeTypes,
      })
      const stored = await storage!.download(objectKey(row.key, type)).catch((error) => {
        if (error instanceof FilesError && error.code === "NotFound") return null
        throw error
      })
      if (!stored) return c.notFound()
      c.header("Vary", "Accept", { append: true })
      // WHY: a web app on another address may show the picture too, since anyone may read it.
      c.header("Cross-Origin-Resource-Policy", "cross-origin")
      // WHY: a new file has a new id, so what this one answers never changes.
      c.header("Cache-Control", "public, max-age=31536000, immutable")
      return c.body(stored.stream(), 200, {
        "Content-Length": String(stored.size),
        "Content-Type": type,
      })
    },
  )
  .use(authMiddleware)
  .post(
    "/",
    ...route({
      description:
        "Upload a file under a preset, as multipart form data. user-avatar also sets the current user's picture and removes the one before it",
      errors: ["auth", "forbidden", "tooLarge", "validation"],
      ok: fileId,
      sample: `const { data, error } = await unwrap(
  apiClient.v1.files.$post({ form: { file, preset: "user-avatar" } }),
)`,
      tags: ["Files"],
    }),
    createRateLimiter({
      getUserId: (c) => c.get("session")?.userId,
      limit: 10,
      windowMs: 10 * 60 * 1000,
    }),
    // WHY: the form's own lines come on top of the file.
    bodyLimit({ maxSize: largest + 64 * 1024, onError: tooLarge }),
    validated("form", uploadSchema),
    async (c) => {
      const { file, preset } = c.req.valid("form")
      const { id: userId } = c.get("user")
      if (file.size > FILE_PRESETS[preset].maxSize) tooLarge()
      const pictures = await toPictures(await file.bytes(), FILE_PRESETS[preset]).catch(() => {
        throw new ApiError(400, "BAD_REQUEST", UNREADABLE_PICTURE)
      })

      const id = crypto.randomUUID()
      const key = `user/${userId}/${preset}/${id}`
      const { mimeTypes } = FILE_PRESETS[preset]
      const save = async () => {
        const { errors } = await storage!.upload(
          pictures.map(({ bytes, type }) => ({
            body: bytes,
            contentType: type,
            key: objectKey(key, type),
          })),
        )
        if (errors?.[0]) throw errors[0].error
        return db.transaction(async (tx) => {
          // WHY: first, since it locks the user's row: two uploads at once then run in turn, and neither removes the picture the other has set.
          await tx
            .update(users)
            .set({ image: preset === "user-avatar" ? `/api/v1/files/${id}` : users.image })
            .where(eq(users.id, userId))
          const old = await tx
            .delete(files)
            .where(and(eq(files.userId, userId), eq(files.preset, preset)))
            .returning()
          await tx.insert(files).values({ id, userId, key, mimeTypes, preset })
          return old
        })
      }
      // WHY: with no row to point at them, the files just stored go too: the storage took only one, or the account was deleted a moment ago.
      const replaced = await save().catch(async (error) => {
        await removeStored([{ key, mimeTypes }])
        throw error
      })
      await Promise.all([refreshSessionCookie(c), removeStored(replaced)])
      return c.json({ data: { id } })
    },
  )
  .delete(
    "/:id",
    ...route({
      description:
        "Delete a file of the current user's own, and clear their picture if it is that file",
      errors: ["auth", "forbidden", "notFound", "validation"],
      ok: fileId,
      tags: ["Files"],
    }),
    validated("param", fileId),
    async (c) => {
      const { id } = c.req.valid("param")
      const { id: userId } = c.get("user")
      const removed = await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ image: null })
          .where(and(eq(users.id, userId), eq(users.image, `/api/v1/files/${id}`)))
        return tx
          .delete(files)
          .where(and(eq(files.id, id), eq(files.userId, userId)))
          .returning()
      })
      if (removed.length === 0) return c.notFound()
      await Promise.all([refreshSessionCookie(c), removeStored(removed)])
      return c.json({ data: { id } })
    },
  )

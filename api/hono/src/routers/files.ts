import { auth, PUBLIC_FILES_PATH, USER_FILE_ID } from "@packages/auth"
import type { Session } from "@packages/auth"
import { FILE_PRESETS } from "@packages/config/files"
import type { FileMimeType, FilePreset } from "@packages/config/files"
import { db, user as users } from "@packages/db"
import { env } from "@packages/env/api-hono"
import {
  deleteUserFile,
  files,
  findUserFile,
  finishFileUpload,
  hasFileType,
  missingFileAsNull,
  newUserFile,
  runAfterResponse,
  userFileRecords,
  variantKey,
} from "@packages/files"
import type { Files } from "@packages/files"
import { and, eq, inArray } from "drizzle-orm"
import { Hono } from "hono"
import type { Context } from "hono"
import { describeRoute, resolver } from "hono-openapi"
import { bodyLimit } from "hono/body-limit"
import { z } from "zod"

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

const fileNotFound = (c: Context) => {
  c.header("Cache-Control", "no-store")
  return c.notFound()
}

// WHY: the first of the file's mimeTypes the Accept header names, else the last, which every client reads
const preferredType = (accept: string | undefined, mimeTypes: FileMimeType[]) => {
  // WHY: q=0 says the client does not take that type
  const named = (accept ?? "")
    .split(",")
    .filter((part) => !/;\s*q=0(\.0*)?\s*(;|$)/.test(part))
    .map((part) => part.split(";")[0]!.trim())
  return mimeTypes.find((type) => named.includes(type)) ?? mimeTypes.at(-1)!
}

export const sendFile = async (
  c: Context,
  store: Pick<Files, "download" | "head"> | null,
  stored: { key: string; mimeTypes: FileMimeType[] },
  cacheControl: string,
) => {
  const contentType = preferredType(c.req.header("Accept"), stored.mimeTypes)
  const key = variantKey(stored.key, contentType)
  // WHY: appended, so it stands beside the Vary that CORS set
  c.header("Vary", "Accept", { append: true })
  const headers = {
    "Cache-Control": cacheControl,
    "Content-Type": contentType,
    // WHY: the web is another origin, and the default same-origin policy would block its <img>
    "Cross-Origin-Resource-Policy": "cross-origin",
    "X-Content-Type-Options": "nosniff",
  }
  // WHY: Hono runs the GET route for a HEAD, which a client polls with, so it must not open the file
  if (c.req.method === "HEAD") {
    const info = await store?.head(key).catch(missingFileAsNull)
    if (!info) return fileNotFound(c)
    return c.body(null, 200, { ...headers, "Content-Length": String(info.size) })
  }
  const file = await store?.download(key).catch(missingFileAsNull)
  if (!file) return fileNotFound(c)
  return c.body(file.stream(), 200, { ...headers, "Content-Length": String(file.size) })
}

const fileResponses = {
  200: {
    content: {
      "image/avif": { example: "<bytes>", schema: { format: "binary", type: "string" } },
      "image/webp": { example: "<bytes>", schema: { format: "binary", type: "string" } },
    },
    description: "OK",
  },
  ...notFoundErrorResponses,
} as const

const fileIdParameter = {
  name: "id",
  example: "3f8b1c2e-9a1b-4d5e-8f70-1a2b3c4d5e6f",
  in: "path",
} as const

export const publicFilesRouter = new Hono().get(
  // WHY: a v4 UUID alone, so /private and any other name pass on to /v1
  `/:id{${USER_FILE_ID.source.slice(1, -1)}}`,
  describeRoute({
    description:
      "Read a stored file by its id, processed versions only. Public, and cacheable for good: a new upload has a new id",
    parameters: [fileIdParameter],
    responses: fileResponses,
    tags: ["Files"],
    ...({
      "x-codeSamples": [
        {
          label: "fetch",
          lang: "typescript",
          source: `import { apiUrl } from "@/lib/api/client"

const response = await fetch(new URL(\`/api/v1/files/\${id}\`, apiUrl))`,
        },
      ],
    } as object),
  }),
  // WHY: a page of members loads many avatars at once, so they count apart from the API's budget
  createRateLimiter({ limit: 600 }),
  async (c) => {
    const file = await findUserFile(c.req.param("id")!)
    if (!file || FILE_PRESETS[file.preset]?.visibility !== "public") return fileNotFound(c)
    return sendFile(c, files, file, "public, max-age=31536000, immutable")
  },
)

const presetNames = Object.keys(FILE_PRESETS) as [FilePreset, ...FilePreset[]]

const uploadSchema = z.object({
  file: z.instanceof(File).meta({ example: "avatar.png", format: "binary", type: "string" }),
  preset: z.enum(presetNames).meta({ example: "user-avatar" }),
})

const fileIdResponse = resolver(
  z.object({ data: z.object({ id: z.string().meta({ example: fileIdParameter.example }) }) }),
)

const uploadLimiters = Object.fromEntries(
  presetNames.map((preset) => [
    preset,
    createRateLimiter({
      ...FILE_PRESETS[preset].rateLimit,
      getUserId: (c) => c.get("session")?.userId,
    }),
  ]),
) as Record<FilePreset, ReturnType<typeof createRateLimiter>>

const fileUrl = (id: string) => new URL(`${PUBLIC_FILES_PATH}${id}`, env.HONO_APP_URL).href

const findOwnFile = async (id: string, userId: string) => {
  const file = USER_FILE_ID.test(id) ? await findUserFile(id) : null
  // WHY: another user's file answers as an unknown one, so an id tells nothing
  return file && file.userId === userId ? file : null
}

// WHY: through Better Auth, not the table, so its cached session cookie drops the image at once
const clearUserImage = async (c: Context) => {
  const { headers } = await auth.api.updateUser({
    body: { image: null },
    headers: c.req.raw.headers,
    returnHeaders: true,
  })
  for (const cookie of headers.getSetCookie()) c.header("Set-Cookie", cookie, { append: true })
}

export const userFilesRouter = new Hono<{ Variables: Session }>()
  .use(
    "/*",
    requireFeature(() => files !== null),
  )
  .get(
    "/private/:id",
    describeRoute({
      description: "Read a file of the current user's own by its id, whatever its visibility",
      parameters: [fileIdParameter],
      responses: { ...fileResponses, ...authErrorResponses },
      tags: ["v1"],
      ...({
        "x-codeSamples": [
          {
            label: "hono/client",
            lang: "typescript",
            source: `import { apiClient } from "@/lib/api/client"

const response = await apiClient.v1.files.private[":id"].$get({ param: { id } })`,
          },
        ],
      } as object),
    }),
    async (c) => {
      const file = await findOwnFile(c.req.param("id"), c.get("user").id)
      if (!file) return fileNotFound(c)
      // WHY: never stored, so a browser shared after sign-out keeps no copy
      return sendFile(c, files, file, "private, no-store")
    },
  )
  .post(
    "/",
    describeRoute({
      description:
        "Upload a file under a preset: user-avatar takes a JPEG, PNG, WebP or AVIF up to 4 MB and stores it as a 256px AVIF and WebP. Answers at once with the id the file will have, readable once processed",
      tags: ["v1"],
      ...({
        "x-codeSamples": [
          {
            label: "hono/client",
            lang: "typescript",
            source: `import { apiClient, unwrap } from "@/lib/api/client"

const { data, error } = await unwrap(
  apiClient.v1.files.$post({ form: { file, preset: "user-avatar" } }),
)`,
          },
        ],
      } as object),
      responses: {
        202: {
          content: { "application/json": { schema: fileIdResponse } },
          description: "Accepted",
        },
        ...authErrorResponses,
        ...notFoundErrorResponses,
        ...payloadTooLargeErrorResponses,
        ...unsupportedMediaTypeErrorResponses,
        ...validationErrorResponses,
      },
    }),
    bodyLimit({
      // WHY: the multipart framing comes on top of the file
      maxSize: Math.max(...presetNames.map((name) => FILE_PRESETS[name].maxSize)) + 64 * 1024,
      onError: () => {
        throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Payload Too Large")
      },
    }),
    validated("form", uploadSchema),
    (c, next) => uploadLimiters[c.req.valid("form").preset](c as Context, next),
    async (c) => {
      const { file, preset } = c.req.valid("form")
      const rule = FILE_PRESETS[preset]
      if (file.size > rule.maxSize) {
        throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Payload Too Large")
      }
      const bytes = await file.bytes()
      if (!hasFileType(bytes, rule.accept)) {
        throw new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "This preset does not take this file")
      }

      const { id: userId } = c.get("user")
      const upload = newUserFile(userId, preset)
      runAfterResponse(
        finishFileUpload({
          bytes,
          file: upload,
          records: userFileRecords,
          // WHY: a profile that showed a file this upload removes moves to the newest one
          replace: async (removed, newest) => {
            await db
              .update(users)
              .set({ image: fileUrl(newest) })
              .where(and(eq(users.id, userId), inArray(users.image, removed.map(fileUrl))))
          },
          store: files!,
        }),
        `file processing failed: ${upload.id}`,
      )
      return c.json({ data: { id: upload.id } }, 202)
    },
  )
  .delete(
    "/:id",
    describeRoute({
      description:
        "Delete a file of the current user's own by its id, and clear the user's image if it shows that file",
      parameters: [fileIdParameter],
      tags: ["v1"],
      ...({
        "x-codeSamples": [
          {
            label: "hono/client",
            lang: "typescript",
            source: `import { apiClient, unwrap } from "@/lib/api/client"

const { data, error } = await unwrap(apiClient.v1.files[":id"].$delete({ param: { id } }))`,
          },
        ],
      } as object),
      responses: {
        200: { content: { "application/json": { schema: fileIdResponse } }, description: "OK" },
        ...authErrorResponses,
        ...notFoundErrorResponses,
      },
    }),
    async (c) => {
      const id = c.req.param("id")
      const { id: userId } = c.get("user")
      const file = await findOwnFile(id, userId)
      if (!file) return fileNotFound(c)
      // WHY: the row, not the session, whose cached cookie may name an older image
      const [user] = await db.select({ image: users.image }).from(users).where(eq(users.id, userId))
      if (user?.image === fileUrl(id)) await clearUserImage(c)
      await deleteUserFile(files!, userFileRecords, file)
      return c.json({ data: { id } })
    },
  )

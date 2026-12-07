import type { Session } from "@packages/auth"
import { Hono } from "hono"
import { describeRoute, resolver } from "hono-openapi"
import { z } from "zod"

import { authErrorResponses } from "@/lib/error"
import { authMiddleware } from "@/middlewares"
import { adminRouter } from "@/routers/admin"

const sessionSchema = z.object({
  id: z.string().meta({ example: "6kpGKXeJAKfB4MERWrfdyFdKd1ZB0Czo" }),
  userId: z.string().meta({ example: "iO8PZYiiwR6e0o9XDtqyAmUemv1Pc8tc" }),
  ipAddress: z.string().nullable().meta({ example: "202.9.121.21" }),
  token: z.string().meta({ example: "Ds8MdODZSgu57rbR8hzapFlcv6IwoIgD" }),
  userAgent: z.string().nullable().meta({ example: "Mozilla/5.0 Chrome/143.0.0.0 Safari/537.36" }),
  createdAt: z.string().meta({ example: "2026-01-21T13:06:25.712Z", format: "date-time" }),
  expiresAt: z.string().meta({ example: "2026-01-28T13:06:25.712Z", format: "date-time" }),
  updatedAt: z.string().meta({ example: "2026-01-21T13:06:25.712Z", format: "date-time" }),
})

const userSchema = z.object({
  id: z.string().meta({ example: "iO8PZYiiwR6e0o9XDtqyAmUemv1Pc8tc" }),
  name: z.string().meta({ example: "John Doe" }),
  email: z.string().meta({ example: "user@example.com" }),
  emailVerified: z.boolean().meta({ example: true }),
  image: z.string().nullable().meta({ example: "https://example.com/avatar.png" }),
  createdAt: z.string().meta({ example: "2025-12-17T14:33:40.317Z", format: "date-time" }),
  updatedAt: z.string().meta({ example: "2025-12-17T14:33:40.317Z", format: "date-time" }),
})

export const v1Router = new Hono<{
  Variables: Session
}>()
  .use("/*", authMiddleware)
  .get(
    "/session",
    describeRoute({
      description: "Get current session only",
      tags: ["v1"],
      ...({
        "x-codeSamples": [
          {
            label: "hono/client",
            lang: "typescript",
            source: `import { apiClient, unwrap } from "@/lib/api/client"

const { data, error } = await unwrap(apiClient.v1.session.$get())`,
          },
        ],
      } as object),
      responses: {
        200: {
          content: {
            "application/json": {
              schema: resolver(z.object({ data: sessionSchema })),
            },
          },
          description: "OK",
        },
        ...authErrorResponses,
      },
    }),
    (c) => {
      // Named field by field rather than handed the session straight out: that object also carries the active organization, the active team and impersonatedBy, none of which this route documents, and its own key order is the row's rather than the one declared above.
      const session = c.get("session")
      const data = {
        id: session.id,
        userId: session.userId,
        ipAddress: session.ipAddress,
        token: session.token,
        userAgent: session.userAgent,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        updatedAt: session.updatedAt,
      }
      return c.json({ data })
    },
  )
  .get(
    "/user",
    describeRoute({
      description: "Get current user only",
      tags: ["v1"],
      ...({
        "x-codeSamples": [
          {
            label: "hono/client",
            lang: "typescript",
            source: `import { apiClient, unwrap } from "@/lib/api/client"

const { data, error } = await unwrap(apiClient.v1.user.$get())`,
          },
        ],
      } as object),
      responses: {
        200: {
          content: {
            "application/json": {
              schema: resolver(z.object({ data: userSchema })),
            },
          },
          description: "OK",
        },
        ...authErrorResponses,
      },
    }),
    (c) => {
      // Same reason as the session above: the object carries the console's own columns, which this route does not document.
      const user = c.get("user")
      const data = {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        image: user.image,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      }
      return c.json({ data })
    },
  )
  .route("/admin", adminRouter)

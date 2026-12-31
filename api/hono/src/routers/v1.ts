import type { Session } from "@packages/auth"
import { auth } from "@packages/auth"
import { isBanned } from "@packages/auth/access"
import { db, session as sessionTable } from "@packages/db"
import { and, desc, eq, gt, isNull, ne } from "drizzle-orm"
import { Hono } from "hono"
import { z } from "zod"

import { ApiError, MESSAGES } from "@/lib/error"
import { route } from "@/lib/route"
import { isoTimestamp } from "@/lib/schema"
import { authMiddleware } from "@/middlewares"
import { adminRouter } from "@/routers/admin"

const sessionSchema = z.object({
  id: z.string().meta({ example: "6kpGKXeJAKfB4MERWrfdyFdKd1ZB0Czo" }),
  userId: z.string().meta({ example: "iO8PZYiiwR6e0o9XDtqyAmUemv1Pc8tc" }),
  ipAddress: z.string().nullable().meta({ example: "202.9.121.21" }),
  token: z.string().meta({ example: "Ds8MdODZSgu57rbR8hzapFlcv6IwoIgD" }),
  userAgent: z.string().nullable().meta({ example: "Mozilla/5.0 Chrome/143.0.0.0 Safari/537.36" }),
  createdAt: isoTimestamp("2026-01-21T13:06:25.712Z"),
  expiresAt: isoTimestamp("2026-01-28T13:06:25.712Z"),
  updatedAt: isoTimestamp("2026-01-21T13:06:25.712Z"),
})

const userSchema = z.object({
  id: z.string().meta({ example: "iO8PZYiiwR6e0o9XDtqyAmUemv1Pc8tc" }),
  name: z.string().meta({ example: "John Doe" }),
  email: z.string().meta({ example: "user@example.com" }),
  emailVerified: z.boolean().meta({ example: true }),
  image: z.string().nullable().meta({ example: "https://example.com/avatar.png" }),
  createdAt: isoTimestamp("2025-12-17T14:33:40.317Z"),
  updatedAt: isoTimestamp("2025-12-17T14:33:40.317Z"),
})

const sessionsSchema = z.object({
  more: z.boolean().meta({ example: false }),
  sessions: z.array(sessionSchema.pick({ id: true, userAgent: true, updatedAt: true })),
})

// WHY: the page that shows them stays light.
const SESSIONS_SHOWN = 50

// WHY: the cookie can name a session for 5 minutes after it ended, and a renewal here would lose its cookie.
const otherSessions = async (headers: Headers) => {
  const current = await auth.api.getSession({
    headers,
    query: { disableCookieCache: true, disableRefresh: true },
  })
  if (!current || isBanned(current.user)) {
    throw new ApiError(401, "UNAUTHORIZED", MESSAGES.unauthorized)
  }
  return and(
    eq(sessionTable.userId, current.user.id),
    ne(sessionTable.id, current.session.id),
    gt(sessionTable.expiresAt, new Date()),
    isNull(sessionTable.impersonatedBy),
  )
}

export const v1Router = new Hono<{
  Variables: Session
}>()
  .use("/*", authMiddleware)
  .get(
    "/session",
    ...route({
      description: "Get current session only",
      errors: ["auth"],
      ok: sessionSchema,
      tags: ["v1"],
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
    "/sessions",
    ...route({
      description: "List your other sessions. `more` says that some are left out.",
      errors: ["auth"],
      ok: sessionsSchema,
      tags: ["v1"],
    }),
    async (c) => {
      const rows = await db
        .select({
          id: sessionTable.id,
          userAgent: sessionTable.userAgent,
          updatedAt: sessionTable.updatedAt,
        })
        .from(sessionTable)
        .where(await otherSessions(c.req.raw.headers))
        .orderBy(desc(sessionTable.updatedAt))
        .limit(SESSIONS_SHOWN + 1)
      const sessions = rows.slice(0, SESSIONS_SHOWN)
      return c.json({ data: { more: rows.length > sessions.length, sessions } })
    },
  )
  .delete(
    "/sessions",
    ...route({
      description:
        "End one of your other sessions. `ended` is false when you have no such session, so nothing ended.",
      errors: ["auth"],
      json: sessionSchema.pick({ id: true }),
      ok: z.object({ ended: z.boolean().meta({ example: true }) }),
      tags: ["v1"],
    }),
    async (c) => {
      const { headers } = c.req.raw
      const [found] = await db
        .select({ token: sessionTable.token })
        .from(sessionTable)
        .where(and(await otherSessions(headers), eq(sessionTable.id, c.req.valid("json").id)))
      if (!found) return c.json({ data: { ended: false } })
      const { status } = await auth.api.revokeSession({ body: found, headers })
      if (!status) throw new Error("the session did not end")
      return c.json({ data: { ended: true } })
    },
  )
  .get(
    "/user",
    ...route({
      description: "Get current user only",
      errors: ["auth"],
      ok: userSchema,
      tags: ["v1"],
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

import type { Session } from "@packages/auth"
import { auth, finishDeletions, keepAccount, requestDeletion } from "@packages/auth"
import { isClosed } from "@packages/auth/access"
import { MAX_EMAIL_LENGTH } from "@packages/config/limits"
import { env } from "@packages/env/api-hono"
import { constantTimeEqual } from "better-auth/crypto"
import { Hono } from "hono"
import type { Context } from "hono"
import { z } from "zod"

import { ApiError, MESSAGES } from "@/lib/error"
import { trustedOrigin } from "@/lib/origin"
import { route } from "@/lib/route"
import { isoTimestamp } from "@/lib/schema"
import { authMiddleware } from "@/middlewares"

const answer = z.object({ deleteAt: isoTimestamp("2026-01-22T13:06:25.712Z").nullable() })

const requestSchema = z.object({
  email: z
    .string()
    .max(MAX_EMAIL_LENGTH)
    .meta({ description: "The account's own email address", example: "jane@example.com" }),
})

const change = async (
  c: Context<{ Variables: Session }>,
  write: (session: Session["session"]) => ReturnType<typeof keepAccount | typeof requestDeletion>,
) => {
  // WHY: these two take requests from the app's own pages.
  trustedOrigin(c)
  const { headers } = c.req.raw
  // WHY: a change to an account reads the session from the database, and a renewal here would lose its cookie.
  const session = await auth.api.getSession({
    headers,
    query: { disableCookieCache: true, disableRefresh: true },
  })
  if (!session || isClosed(session.user)) {
    throw new ApiError(401, "UNAUTHORIZED", MESSAGES.unauthorized)
  }
  const result = await write(session.session)
  if ("refusal" in result) {
    throw new ApiError(403, result.refusal.code, result.refusal.message)
  }
  // WHY: the session cookie holds the account for 5 minutes, so it is written again with the new time.
  const renewed = await auth.api.getSession({
    headers,
    query: { disableCookieCache: true },
    returnHeaders: true,
  })
  for (const cookie of renewed.headers.getSetCookie()) {
    c.header("Set-Cookie", cookie, { append: true })
  }
  return c.json({ data: { deleteAt: result.deleteAt?.toISOString() ?? null } })
}

export const deletionsRouter = new Hono<{ Variables: Session }>()
  // WHY: no authMiddleware here, since a banned person reads why their account can't be deleted.
  .post(
    "/",
    ...route({
      description:
        "Ask for the deletion of your own account, with its email address. It closes at the time in the answer, and until then you can keep it. A second request leaves the first time as it is.",
      errors: ["auth", "forbidden"],
      json: requestSchema,
      ok: answer,
      tags: ["Deletions"],
    }),
    (c) => change(c, (session) => requestDeletion(session, c.req.valid("json").email)),
  )
  .delete(
    "/",
    authMiddleware,
    ...route({
      description: "Take the request back and keep your own account",
      errors: ["auth", "forbidden"],
      ok: answer,
      tags: ["Deletions"],
    }),
    (c) => change(c, keepAccount),
  )
  .post(
    "/finish",
    ...route({
      description:
        "Delete the accounts whose time has passed. The hourly schedule calls it. It takes no input, and with CRON_SECRET set it answers 401 without it.",
      errors: ["auth"],
      ok: z.object({ message: z.string().meta({ example: "ok" }) }),
      tags: ["Deletions"],
    }),
    async (c) => {
      const given = c.req.header("authorization") ?? ""
      if (env.CRON_SECRET && !constantTimeEqual(given, `Bearer ${env.CRON_SECRET}`)) {
        throw new ApiError(401, "UNAUTHORIZED", MESSAGES.unauthorized)
      }
      await finishDeletions()
      return c.json({ data: { message: "ok" } })
    },
  )

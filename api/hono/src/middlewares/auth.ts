import type { Session } from "@packages/auth"
import { auth } from "@packages/auth"
import { isBanned } from "@packages/auth/access"
import { rateLimit } from "@packages/rate-limit"
import type { Context, Next } from "hono"
import { createMiddleware } from "hono/factory"

import { ApiError } from "@/lib/error"

const userRateLimit = rateLimit({ by: (c) => c.get("session")?.userId, factor: 2 })

export const authMiddleware = createMiddleware<{ Variables: Session }>(async (c, next) => {
  const { headers, response: session } = await auth.api.getSession({
    headers: c.req.raw.headers,
    returnHeaders: true,
  })

  // forward the session_data cookie so the cookie cache actually primes; getSession without this silently drops better-auth's Set-Cookie
  for (const cookie of headers.getSetCookie()) {
    c.header("Set-Cookie", cookie, { append: true })
  }

  if (!session || isBanned(session.user)) {
    throw new ApiError(401, "UNAUTHORIZED", "Unauthorized")
  }

  c.set("session", session.session)
  c.set("user", session.user)

  return userRateLimit(c as Context, next as Next)
})

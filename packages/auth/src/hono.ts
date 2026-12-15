import { rateLimit } from "@packages/rate-limit"
import type { Context, Next } from "hono"
import { createMiddleware } from "hono/factory"
import { HTTPException } from "hono/http-exception"

import { isBanned, reachesConsole } from "@/access"
import type { ConsoleRole } from "@/access"
import { auth } from "@/index"
import type { Session } from "@/index"

const userRateLimit = rateLimit({ by: (c) => c.get("session")?.userId, factor: 2 })

export const authMiddleware = createMiddleware<{ Variables: Session }>(async (c, next) => {
  const { headers, response: session } = await auth.api.getSession({
    headers: c.req.raw.headers,
    returnHeaders: true,
  })

  // WHY: getSession drops better-auth's Set-Cookie, so the session_data cookie cache never primes without this
  for (const cookie of headers.getSetCookie()) {
    c.header("Set-Cookie", cookie, { append: true })
  }

  if (!session || isBanned(session.user)) {
    throw new HTTPException(401, { message: "Unauthorized" })
  }

  c.set("session", session.session)
  c.set("user", session.user)

  return userRateLimit(c as Context, next as Next)
})

// WHY: the uncached read makes a grant, demotion or ban count on the next request, and the ban check covers one written straight to the database
export const requireConsoleRole = (minimum: ConsoleRole) => {
  return createMiddleware<{ Variables: Session }>(async (c, next) => {
    const session = await auth.api.getSession({
      headers: c.req.raw.headers,
      query: { disableCookieCache: true },
    })
    if (!session) {
      throw new HTTPException(401, { message: "Unauthorized" })
    }
    if (!reachesConsole(session.user, minimum)) {
      throw new HTTPException(403, { message: "Console access required" })
    }
    c.set("session", session.session)
    c.set("user", session.user)
    return next()
  })
}

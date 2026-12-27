import { auth, enabledProviders } from "@packages/auth"
import type { AuthProvider } from "@packages/auth"
import type { Server } from "bun"
import { Hono } from "hono"
import { z } from "zod"

import { agentSignInEnabled } from "@/lib/agent-signin"
import { route } from "@/lib/route"
import { requireFeature } from "@/middlewares"

// WHY: keyed by every provider, so one added to AuthProvider fails the type check until the spec lists it.
const SIGN_IN_PROVIDERS = {
  agent: "agent",
  github: "github",
  google: "google",
  "magic-link": "magic-link",
} as const satisfies { [P in AuthProvider | "agent"]: P }

export const authRouter = new Hono()
  .on("ALL", ["/callback/*", "/magic-link/*", "/sign-in/*"], async (c, next) => {
    // WHY: Better Auth never sees the connection, so a visitor who comes with no header is counted by the connection's address.
    const { headers } = c.req.raw
    const peer = (c.env as Partial<Server<unknown>> | undefined)?.requestIP?.(c.req.raw)?.address
    if (peer && !headers.get("x-forwarded-for")) headers.set("x-forwarded-for", peer)
    await next()
  })
  .get("/get-session", (c) => auth.handler(c.req.raw))
  .get(
    "/providers",
    ...route({
      description: "The sign-in methods this deployment has enabled",
      ok: z.object({
        providers: z.array(z.enum(SIGN_IN_PROVIDERS)).meta({ example: ["github", "google"] }),
      }),
      tags: ["Auth"],
    }),
    (c) =>
      c.json({
        data: {
          providers: [...enabledProviders, ...(agentSignInEnabled() ? ["agent" as const] : [])],
        },
      }),
  )
  .use("/open-api/*", requireFeature("apiDocs"))
  .use("/organization/*", requireFeature("organizations"))
  .use("/reference/*", requireFeature("apiDocs"))
  .on(["GET", "POST"], "/*", (c) => {
    if (c.req.method === "GET" && !c.req.path.endsWith("/list-sessions")) {
      return auth.handler(c.req.raw)
    }
    // WHY: a change to an account reads the session from the database.
    const headers = new Headers(c.req.raw.headers)
    const cookie = headers.get("cookie")
    if (cookie) headers.set("cookie", cookie.replace(/(session_data[^=;]*)=[^;]*/g, "$1="))
    return auth.handler(new Request(c.req.raw, { headers }))
  })

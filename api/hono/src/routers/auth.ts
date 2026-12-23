import { auth, enabledProviders } from "@packages/auth"
import type { AuthProvider } from "@packages/auth"
import { Hono } from "hono"
import { z } from "zod"

import { agentSignInEnabled } from "@/lib/agent-signin"
import { ApiError } from "@/lib/error"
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
  .use("/organization/*", requireFeature("organizations"))
  // WHY: Better Auth creates an organization on the cached session, and for the 5 minutes after an account is deleted that would leave one with no members.
  .use("/organization/create", async (c, next) => {
    const session = await auth.api.getSession({
      headers: c.req.raw.headers,
      query: { disableCookieCache: true },
    })
    if (!session) throw new ApiError(401, "UNAUTHORIZED", "Unauthorized")
    return next()
  })
  .on(["GET", "POST"], "/*", (c) => auth.handler(c.req.raw))

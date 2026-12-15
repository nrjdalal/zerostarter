import { auth, enabledProviders } from "@packages/auth"
import type { AuthProvider } from "@packages/auth"
import { Hono } from "hono"
import { describeRoute, resolver } from "hono-openapi"
import { z } from "zod"

import { agentSignInEnabled } from "@/lib/agent-signin"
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
    describeRoute({
      description: "The sign-in methods this deployment has enabled",
      tags: ["Auth"],
      ...({
        "x-codeSamples": [
          {
            label: "hono/client",
            lang: "typescript",
            source: `import { apiClient, unwrap } from "@/lib/api/client"

const { data, error } = await unwrap(apiClient.auth.providers.$get())`,
          },
        ],
      } as object),
      responses: {
        200: {
          content: {
            "application/json": {
              schema: resolver(
                z.object({
                  data: z.object({
                    providers: z
                      .array(z.enum(SIGN_IN_PROVIDERS))
                      .meta({ example: ["github", "google"] }),
                  }),
                }),
              ),
            },
          },
          description: "OK",
        },
      },
    }),
    (c) =>
      c.json({
        data: {
          providers: [...enabledProviders, ...(agentSignInEnabled() ? ["agent" as const] : [])],
        },
      }),
  )
  .use("/organization/*", requireFeature("organizations"))
  .on(["GET", "POST"], "/*", (c) => auth.handler(c.req.raw))

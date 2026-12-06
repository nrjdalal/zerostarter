import { site } from "@packages/config/site"
import { getBuildVersion } from "@packages/env"
import { env } from "@packages/env/api-hono"
import { Hono } from "hono"
import { describeRoute, generateSpecs, resolver } from "hono-openapi"
import { cors } from "hono/cors"
import { HTTPException } from "hono/http-exception"
import { logger } from "hono/logger"
import { z } from "zod"

import { apiReference } from "@/lib/api-reference"
import { errorHandler, globalErrorResponses, jsonError } from "@/lib/error"
import { securityHeaderMap, securityHeaders } from "@/lib/secure-headers"
import { createServer, upgradeWebSocket } from "@/lib/server"
import { rateLimiterMiddleware, requireFeature } from "@/middlewares"
import { agentsRouter, authRouter, v1Router, waitlistRouter } from "@/routers"

const BUILD_VERSION = getBuildVersion()

const health = { data: { message: "ok", version: BUILD_VERSION, environment: env.NODE_ENV } }

const app = new Hono()

app.use(
  "*",
  cors({
    origin: env.HONO_TRUSTED_ORIGINS,
    allowHeaders: ["content-type", "authorization"],
    allowMethods: ["DELETE", "GET", "OPTIONS", "PATCH", "POST", "PUT"],
    exposeHeaders: ["content-length"],
    maxAge: 600,
    credentials: true,
  }),
  securityHeaders,
  logger(),
  rateLimiterMiddleware,
)

app.onError(errorHandler)
app.notFound((c) => jsonError(c, 404, "NOT_FOUND", "Not Found"))

// The spec is the same for every caller and changes only on deploy, so it is serialized once, on its first request.
let openApiSpec: string | undefined

const routes = app
  .get("/", (c) => {
    const data = { version: BUILD_VERSION, environment: env.NODE_ENV }
    return c.json({ data })
  })
  .get("/headers", (c) => {
    if (env.NODE_ENV !== "local" && env.NODE_ENV !== "development") {
      throw new HTTPException(403, { message: "Forbidden" })
    }
    const data = c.req.header()
    return c.json({ data })
  })
  .basePath("/api")
  .get(
    "/health",
    describeRoute({
      tags: ["System"],
      description: "Get the system health",
      ...({
        "x-codeSamples": [
          {
            lang: "typescript",
            label: "hono/client",
            source: `import { apiClient, unwrap } from "@/lib/api/client"

const { data, error } = await unwrap(apiClient.health.$get())`,
          },
        ],
      } as object),
      responses: {
        200: {
          description: "OK",
          content: {
            "application/json": {
              schema: resolver(
                z.object({
                  data: z.object({
                    environment: z
                      .enum(["local", "development", "test", "staging", "production"])
                      .meta({ example: env.NODE_ENV }),
                    message: z.string().meta({ example: "ok" }),
                    version: z.string().meta({ example: BUILD_VERSION }),
                  }),
                }),
              ),
            },
          },
        },
      },
    }),
    (c) => c.json(health),
  )
  .get(
    "/health/ws",
    describeRoute({
      tags: ["System"],
      description:
        "Live system health over a WebSocket. On connect the server sends a snapshot, then a heartbeat every 5s. Each frame is JSON: { message, version, environment, timestamp }.",
      ...({
        "x-codeSamples": [
          {
            lang: "typescript",
            label: "hono/client",
            source: `import { apiClient } from "@/lib/api/client"

const socket = apiClient.health.ws.$ws()
socket.addEventListener("message", (event) => {
  const health = JSON.parse(event.data)
})`,
          },
        ],
      } as object),
      responses: {
        101: { description: "Switching Protocols: the WebSocket handshake succeeded." },
      },
    }),
    upgradeWebSocket(() => {
      let heartbeat: ReturnType<typeof setInterval> | null = null
      const snapshot = () =>
        JSON.stringify({
          message: "ok",
          version: BUILD_VERSION,
          environment: env.NODE_ENV,
          timestamp: new Date().toISOString(),
        })
      return {
        onOpen(_event, ws) {
          ws.send(snapshot())
          heartbeat = setInterval(() => ws.send(snapshot()), 5000)
        },
        // onClose fires on every disconnect on both adapters (Bun has no error event; ws always emits close after error), so this covers all cleanup.
        onClose() {
          if (heartbeat) clearInterval(heartbeat)
        },
      }
    }),
  )
  .route("/agents", agentsRouter)
  .route("/auth", authRouter)
  .route("/v1", v1Router)
  .route("/waitlist", waitlistRouter)
  // Gate both the OpenAPI document and the Scalar UI on apiDocs; the UI fetches the spec, so gating only the UI would leave the full spec public.
  .use("/openapi.json", requireFeature("apiDocs"))
  .get("/openapi.json", async (c) => {
    openApiSpec ??= JSON.stringify(
      await generateSpecs(
        app,
        {
          documentation: {
            info: {
              version: BUILD_VERSION,
              title: site.name,
              description: site.apiReferenceDescription,
            },
          },
          // Always-reachable errors (429/500) on every method the API serves; routes add 400/401 in their own responses. Add a method here the day a route starts using it, or its responses ship undocumented.
          defaultOptions: {
            DELETE: { responses: globalErrorResponses },
            GET: { responses: globalErrorResponses },
            PATCH: { responses: globalErrorResponses },
            POST: { responses: globalErrorResponses },
            PUT: { responses: globalErrorResponses },
          },
        },
        c,
      ),
    )
    return c.body(openApiSpec, 200, { "Content-Type": "application/json" })
  })
  .use("/docs", requireFeature("apiDocs"))
  .get("/docs", apiReference)

export type AppType = typeof routes
export type { BatchAnswer, BatchOutcome, BatchRefusalCode } from "@/lib/batch"
export type { ErrorCode } from "@/lib/error"

// Bun answers GET and HEAD /api/health before Hono runs, skipping the log line and the rate limiter, from a body and headers built once at start; it answers a trusted Origin as cors() does, and OPTIONS and other methods still reach Hono.
const healthJson = JSON.stringify(health)
const healthHeaders = { ...securityHeaderMap, "content-type": "application/json", vary: "Origin" }
const trustedHealthHeaders = new Map(
  env.HONO_TRUSTED_ORIGINS.map((origin) => [
    origin,
    {
      ...healthHeaders,
      "access-control-allow-credentials": "true",
      "access-control-allow-origin": origin,
      "access-control-expose-headers": "content-length",
    },
  ]),
)

// Bun.serve() shape locally and self-hosted, Node http.Server on Vercel; see @/lib/server.
export default createServer(app, {
  "/api/health": {
    GET: (req) =>
      new Response(healthJson, {
        headers: trustedHealthHeaders.get(req.headers.get("origin") ?? "") ?? healthHeaders,
      }),
  },
})

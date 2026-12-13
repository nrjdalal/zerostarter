import {
  ApiError,
  apiReference,
  errorHandler,
  jsonError,
  requireFeature,
  route,
  spec,
} from "@packages/api"
import { site } from "@packages/config/site"
import { getBuildVersion, isLocal } from "@packages/env"
import { env } from "@packages/env/api-hono"
import { Hono } from "hono"
import { describeRoute } from "hono-openapi"
import { cors } from "hono/cors"
import { logger } from "hono/logger"
import { z } from "zod"

import { createServer, upgradeWebSocket } from "@/lib/server"
import { rateLimiterMiddleware, securityHeaderMap, securityHeadersMiddleware } from "@/middlewares"
import { agentsRouter, authRouter, v1Router, waitlistRouter } from "@/routers"

const BUILD_VERSION = getBuildVersion()

const health = { data: { environment: env.NODE_ENV, message: "ok", version: BUILD_VERSION } }

const app = new Hono()

app.use(
  "*",
  cors({
    allowHeaders: ["authorization", "content-type"],
    allowMethods: ["DELETE", "GET", "OPTIONS", "PATCH", "POST", "PUT"],
    credentials: true,
    exposeHeaders: ["content-length"],
    maxAge: 600,
    origin: env.HONO_TRUSTED_ORIGINS,
  }),
  securityHeadersMiddleware,
  logger(),
  rateLimiterMiddleware,
)

app.onError(errorHandler(isLocal(env.NODE_ENV)))
app.notFound((c) => jsonError(c, 404, "NOT_FOUND", "Not Found"))

export const routes = app
  .get("/", (c) => {
    const data = { environment: env.NODE_ENV, version: BUILD_VERSION }
    return c.json({ data })
  })
  .get("/headers", (c) => {
    if (env.NODE_ENV !== "local" && env.NODE_ENV !== "development") {
      throw new ApiError(403, "FORBIDDEN", "Forbidden")
    }
    const data = c.req.header()
    return c.json({ data })
  })
  .basePath("/api")
  .get(
    "/health",
    route({
      description: "Get the system health",
      ok: z.object({
        // KEEP ORDER: environments in promotion order, local to production, as NODE_ENV lists them
        environment: z
          .enum(["local", "development", "test", "staging", "production"])
          .meta({ example: env.NODE_ENV }),
        message: z.string().meta({ example: "ok" }),
        version: z.string().meta({ example: BUILD_VERSION }),
      }),
      tags: ["System"],
    }),
    (c) => c.json(health),
  )
  .get(
    "/health/ws",
    describeRoute({
      description:
        "Live system health over a WebSocket. On connect the server sends a snapshot, then a heartbeat every 5s. Each frame is JSON: { environment, message, timestamp, version }.",
      responses: {
        101: { description: "Switching Protocols: the WebSocket handshake succeeded." },
      },
      tags: ["System"],
    }),
    upgradeWebSocket(() => {
      let heartbeat: ReturnType<typeof setInterval> | null = null
      const snapshot = () =>
        JSON.stringify({
          environment: env.NODE_ENV,
          message: "ok",
          timestamp: new Date().toISOString(),
          version: BUILD_VERSION,
        })
      return {
        // onClose fires on every disconnect on both adapters (Bun has no error event; ws always emits close after error), so this covers all cleanup.
        onClose() {
          if (heartbeat) clearInterval(heartbeat)
        },
        onOpen(_event, ws) {
          ws.send(snapshot())
          heartbeat = setInterval(() => ws.send(snapshot()), 5000)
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
  .get(
    "/openapi.json",
    spec(app, {
      title: site.name,
      description: site.apiReferenceDescription,
      version: BUILD_VERSION,
    }),
  )
  .use("/docs", requireFeature("apiDocs"))
  .get("/docs", apiReference)

export type AppType = typeof routes
export type { BatchAnswer, BatchOutcome, BatchRefusalCode } from "@/lib/batch"
export type { ErrorCode } from "@packages/api"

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

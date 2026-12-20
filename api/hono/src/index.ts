import { PUBLIC_FILES_PATH, PUBLIC_FILES_ROUTE, USER_FILE_ID } from "@packages/auth"
import { site } from "@packages/config/site"
import { getBuildVersion } from "@packages/env"
import { env } from "@packages/env/api-hono"
import { Hono } from "hono"
import { describeRoute, generateSpecs, resolver } from "hono-openapi"
import { except } from "hono/combine"
import { cors } from "hono/cors"
import { logger } from "hono/logger"
import { z } from "zod"

import { apiReference } from "@/lib/api-reference"
import { ApiError, errorHandler, globalErrorResponses, jsonError } from "@/lib/error"
import { createServer, upgradeWebSocket } from "@/lib/server"
import {
  rateLimiterMiddleware,
  requireFeature,
  securityHeaderMap,
  securityHeadersMiddleware,
} from "@/middlewares"
import { agentsRouter, authRouter, publicFilesRouter, v1Router, waitlistRouter } from "@/routers"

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
  // WHY: reads of stored files have their own budget, set on their route, and no write does
  except(
    (c) =>
      (c.req.method === "GET" || c.req.method === "HEAD") &&
      c.req.path.startsWith(PUBLIC_FILES_PATH) &&
      USER_FILE_ID.test(c.req.path.slice(PUBLIC_FILES_PATH.length)),
    rateLimiterMiddleware,
  ),
)

app.onError(errorHandler)
app.notFound((c) => jsonError(c, 404, "NOT_FOUND", "Not Found"))

// The spec is the same for every caller and changes only on deploy, so it is serialized once, on its first request.
let openApiSpec: string | undefined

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
    describeRoute({
      description: "Get the system health",
      tags: ["System"],
      ...({
        "x-codeSamples": [
          {
            label: "hono/client",
            lang: "typescript",
            source: `import { apiClient, unwrap } from "@/lib/api/client"

const { data, error } = await unwrap(apiClient.health.$get())`,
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
                    // KEEP ORDER: environments in promotion order, local to production, as NODE_ENV lists them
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
          description: "OK",
        },
      },
    }),
    (c) => c.json(health),
  )
  .get(
    "/health/ws",
    describeRoute({
      description:
        "Live system health over a WebSocket. On connect the server sends a snapshot, then a heartbeat every 5s. Each frame is JSON: { environment, message, timestamp, version }.",
      tags: ["System"],
      ...({
        "x-codeSamples": [
          {
            label: "hono/client",
            lang: "typescript",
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
  // WHY: before /v1, whose session check would otherwise refuse a visitor
  .route(PUBLIC_FILES_ROUTE, publicFilesRouter)
  .route("/v1", v1Router)
  .route("/waitlist", waitlistRouter)
  // Gate both the OpenAPI document and the Scalar UI on apiDocs; the UI fetches the spec, so gating only the UI would leave the full spec public.
  .use("/openapi.json", requireFeature("apiDocs"))
  .get("/openapi.json", async (c) => {
    if (!openApiSpec) {
      const spec = await generateSpecs(
        app,
        {
          // Always-reachable errors (429/500) on every method the API serves; routes add 400/401 in their own responses. Add a method here the day a route starts using it, or its responses ship undocumented.
          defaultOptions: {
            DELETE: { responses: globalErrorResponses },
            GET: { responses: globalErrorResponses },
            PATCH: { responses: globalErrorResponses },
            POST: { responses: globalErrorResponses },
            PUT: { responses: globalErrorResponses },
          },
          documentation: {
            info: {
              title: site.name,
              description: site.apiReferenceDescription,
              version: BUILD_VERSION,
            },
          },
        },
        c,
      )
      // WHY: a WebSocket client reads a failed upgrade as a closed socket, never a JSON body, so the upgrade documents its 101 alone
      for (const code of ["429", "500"])
        delete spec.paths?.["/api/health/ws"]?.get?.responses?.[code]
      openApiSpec = JSON.stringify(spec)
    }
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

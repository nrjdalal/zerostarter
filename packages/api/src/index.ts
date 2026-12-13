import { features } from "@packages/config/site"
import type { Feature } from "@packages/config/site"
import type { Context, MiddlewareHandler } from "hono"
import { ALLOWED_METHODS, describeRoute, generateSpecs, resolver } from "hono-openapi"
import type { ResponsesWithResolver } from "hono-openapi"
import { z } from "zod"

export { apiReference } from "@/api-reference"
export { ApiError, errorHandler, jsonError, validated } from "@/error"

// WHY: every code the { error } envelope can carry, so the TS union, the OpenAPI schema and the web client all derive from one list; "ERROR" is the catch-all for an unmapped HTTPException
export const ERROR_CODES = [
  "AGENT_LOGIN_FAILED",
  "BAD_REQUEST",
  "CONFLICT",
  "ERROR",
  "FORBIDDEN",
  "INTERNAL_SERVER_ERROR",
  "NOT_FOUND",
  "TOO_MANY_REQUESTS",
  "UNAUTHORIZED",
  "VALIDATION_ERROR",
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

const errorEnvelope = z.object({
  error: z.object({ code: z.enum(ERROR_CODES), message: z.string() }),
})

const validationErrorEnvelope = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    issues: z
      .array(z.object({ message: z.string(), path: z.array(z.union([z.string(), z.number()])) }))
      .optional(),
    message: z.string(),
  }),
})

const errorResponse = (code: ErrorCode, message: string) => ({
  content: {
    "application/json": { example: { error: { code, message } }, schema: resolver(errorEnvelope) },
  },
  description: message,
})

// WHY: 400 comes from a validator, 401 from authMiddleware, 403 from the console gate, 404 from a route addressing a row by id, 409 from a unique constraint or a concurrent edit
const ERROR_DOCS: Record<400 | 401 | 403 | 404 | 409, ResponsesWithResolver[string]> = {
  400: {
    content: {
      "application/json": {
        example: {
          error: {
            code: "VALIDATION_ERROR",
            issues: [{ message: "Invalid email address", path: ["email"] }],
            message: "Invalid request payload",
          },
        },
        schema: resolver(validationErrorEnvelope),
      },
    },
    description: "Invalid request payload",
  },
  401: errorResponse("UNAUTHORIZED", "Unauthorized"),
  403: errorResponse("FORBIDDEN", "Forbidden"),
  404: errorResponse("NOT_FOUND", "Not found"),
  409: errorResponse("CONFLICT", "The value already exists"),
}

// WHY: the global rate limiter and onError can answer any matched route, so spec() adds both to every operation
const GLOBAL_ERROR_DOCS = {
  429: errorResponse("TOO_MANY_REQUESTS", "Too Many Requests"),
  500: errorResponse("INTERNAL_SERVER_ERROR", "Internal Server Error"),
}

// WHY: builds the doc alone, so a route keeps validated(...) as its own argument and the RPC client keeps its types
export const route = (options: {
  description: string
  errors?: (keyof typeof ERROR_DOCS)[]
  ok: z.ZodType
  tags: string[]
}) =>
  describeRoute({
    description: options.description,
    responses: {
      200: {
        content: { "application/json": { schema: resolver(z.object({ data: options.ok })) } },
        description: "OK",
      },
      ...Object.fromEntries((options.errors ?? []).map((status) => [status, ERROR_DOCS[status]])),
    },
    tags: options.tags,
  })

type Operation = {
  parameters?: { in: string }[]
  requestBody?: { content?: Record<string, unknown> }
  responses?: Record<string, unknown>
  "x-codeSamples"?: unknown
}

const sample = (path: string, method: string, op: Operation) => {
  const call = `apiClient${path
    .split("/")
    .slice(2)
    .map((part) => part.replace(/^\{(.+)\}$/, ":$1"))
    .map((part) => (/^[A-Za-z_$][\w$]*$/.test(part) ? `.${part}` : `[${JSON.stringify(part)}]`))
    .join("")}`
  if (op.responses?.["101"]) {
    return `import { apiClient } from "@/lib/api/client"\n\nconst socket = ${call}.$ws()\nsocket.addEventListener("message", (event) => {\n  const message = JSON.parse(event.data)\n})`
  }
  const inputs = [
    ...new Set((op.parameters ?? []).map((p) => (p.in === "path" ? "param" : p.in))),
    ...(op.requestBody?.content?.["application/json"] ? ["json"] : []),
  ]
  const args = inputs.length ? `{ ${inputs.join(", ")} }` : ""
  return `import { apiClient, unwrap } from "@/lib/api/client"\n\nconst { data, error } = await unwrap(${call}.$${method}(${args}))`
}

// WHY: the document is the same for every caller and changes only on deploy, so it is built and serialized once, on its first request
export const spec = (
  app: Parameters<typeof generateSpecs>[0],
  info: { description: string; title: string; version: string },
) => {
  let body: string | undefined
  return async (c: Context) => {
    if (!body) {
      const defaults = { responses: GLOBAL_ERROR_DOCS }
      const defaultOptions = Object.fromEntries(ALLOWED_METHODS.map((method) => [method, defaults]))
      const document = await generateSpecs(app, { defaultOptions, documentation: { info } }, c)
      for (const [path, item] of Object.entries(document.paths ?? {})) {
        for (const [method, op] of Object.entries(item ?? {}) as [string, Operation][]) {
          // WHY: a WebSocket client reads a failed upgrade as a closed socket, never a JSON body, so an upgrade documents its 101 alone
          if (op.responses?.["101"]) op.responses = { 101: op.responses["101"] }
          op["x-codeSamples"] = [
            { label: "hono/client", lang: "typescript", source: sample(path, method, op) },
          ]
        }
      }
      body = JSON.stringify(document)
    }
    return c.body(body, 200, { "Content-Type": "application/json" })
  }
}

// WHY: applied with .use() so the route stays mounted (AppType is unchanged) and a fork can flip the flag on later without a code change
export const requireFeature =
  (gate: Feature | (() => boolean)): MiddlewareHandler =>
  async (c, next) => {
    if (!(typeof gate === "function" ? gate() : features[gate])) return c.notFound()
    await next()
  }

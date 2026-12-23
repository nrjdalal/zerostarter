import { expect, test } from "bun:test"

import vercel from "../../../../api/hono/vercel.json"
import { fromRoot } from "../../../root"

const API = fromRoot("api/hono")

// The api's default export served by Bun.serve() in a child process of its own, since env and server.ts read process.env once, when they load.
const PROBE = `
import options from "./src/index"

const server = Bun.serve(options as Parameters<typeof Bun.serve>[0])
const url = server.url + "api/health"
const ask = async (method: string, headers: Record<string, string> = {}) => {
  const res = await fetch(url, { method, headers })
  return { status: res.status, body: await res.text(), headers: Object.fromEntries(res.headers) }
}
const out = {
  trusted: await ask("GET", { origin: "https://admin.example" }),
  untrusted: await ask("GET", { origin: "https://elsewhere.example" }),
  none: await ask("GET"),
  head: await ask("HEAD", { origin: "https://app.example" }),
  preflight: await ask("OPTIONS", { origin: "https://app.example", "access-control-request-method": "GET" }),
  post: await ask("POST"),
}
server.stop(true)
console.log(JSON.stringify(out))
`

const runProbe = async (probe: string) => {
  const proc = Bun.spawn([process.execPath, "-e", probe], {
    cwd: API,
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      HONO_TRUSTED_ORIGINS: "https://app.example,https://admin.example",
      NODE_ENV: "test",
      PORT: "0",
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
    },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  expect(err).toBe("")
  expect(code).toBe(0)
  // logger() prints each request Hono sees to stdout, so the probe's answer is the last line
  return JSON.parse(out.trim().split("\n").at(-1)!)
}

test("Bun answers GET /api/health before Hono, as cors() would, and the preflight and other methods still reach Hono", async () => {
  const { trusted, untrusted, none, head, preflight, post } = await runProbe(PROBE)

  for (const res of [trusted, untrusted, none]) {
    expect(res.status).toBe(200)
    expect(JSON.parse(res.body)).toEqual({
      data: { environment: "test", message: "ok", version: expect.any(String) },
    })
    expect(res.headers["content-type"]).toBe("application/json")
    expect(res.headers.vary).toBe("Origin")
    // answered before the rate limiter, so it carries none of its headers
    expect(res.headers["ratelimit-limit"]).toBeUndefined()
  }

  // a trusted origin reads it with credentials, its own origin echoed, as cors() answers
  expect(trusted.headers["access-control-allow-origin"]).toBe("https://admin.example")
  expect(trusted.headers["access-control-allow-credentials"]).toBe("true")
  expect(trusted.headers["access-control-expose-headers"]).toBe("content-length")
  // any other origin, or none, gets no allow-origin, so a browser on another site cannot read it
  expect(untrusted.headers["access-control-allow-origin"]).toBeUndefined()
  expect(none.headers["access-control-allow-origin"]).toBeUndefined()

  expect(head.status).toBe(200)
  expect(head.headers["access-control-allow-origin"]).toBe("https://app.example")

  // cors() still answers the preflight with the trusted origin
  expect(preflight.status).toBe(204)
  expect(preflight.headers["access-control-allow-origin"]).toBe("https://app.example")
  expect(preflight.headers["access-control-allow-credentials"]).toBe("true")

  // a method the route does not hold falls through to Hono: its 404 envelope, behind the rate limiter
  expect(post.status).toBe(404)
  expect(JSON.parse(post.body)).toEqual({ error: { code: "NOT_FOUND", message: "Not Found" } })
  expect(post.headers["ratelimit-limit"]).toBeDefined()
})

const SPEC_PROBE = `
import options from "./src/index"

const server = Bun.serve(options as Parameters<typeof Bun.serve>[0])
const spec = await (await fetch(server.url + "api/openapi.json")).json()
server.stop(true)
const documented: Record<string, string[]> = {}
for (const [path, methods] of Object.entries<Record<string, any>>(spec.paths)) {
  for (const [method, op] of Object.entries<any>(methods)) {
    const parts = [
      ...(op.parameters ?? []).map((p: { in: string; name: string }) => p.in + ":" + p.name),
      ...Object.keys(op.requestBody?.content ?? {}).map((type) => "body:" + type),
    ]
    if (parts.length) documented[method.toUpperCase() + " " + path] = parts
  }
}
console.log(JSON.stringify(documented))
`

test("the OpenAPI spec documents the query params and the body of every validated request", async () => {
  const query = (...names: string[]) => names.map((name) => "query:" + name)
  const json = ["body:application/json"]
  // WHY: a generated admin router adds its own requests, which its own test holds.
  expect(await runProbe(SPEC_PROBE)).toMatchObject({
    "DELETE /api/v1/admin/allowlist": json,
    "DELETE /api/v1/admin/waitlist": json,
    "GET /api/v1/admin/activity": query("dir", "page", "perPage", "q", "action"),
    "GET /api/v1/admin/allowlist": query("dir", "page", "perPage", "q", "kind", "sort"),
    "GET /api/v1/admin/users": query("dir", "page", "perPage", "q", "role", "sort"),
    "GET /api/v1/admin/waitlist": query("dir", "page", "perPage", "q", "sort"),
    "PATCH /api/v1/admin/users/role": json,
    "PATCH /api/v1/admin/users/status": json,
    "POST /api/v1/admin/allowlist": json,
    "POST /api/waitlist": json,
  })
})

const SECURITY_PROBE = `
import options from "./src/index"

const server = Bun.serve(options as Parameters<typeof Bun.serve>[0])
const ask = async (path: string, method = "GET") => {
  const res = await fetch(server.url + path, { method })
  return { status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() }
}
const out = {
  root: await ask(""),
  health: await ask("api/health"),
  healthHead: await ask("api/health", "HEAD"),
  docs: await ask("api/docs"),
}
server.stop(true)
console.log(JSON.stringify(out))
`

const SECURITY = {
  "content-security-policy-report-only": "default-src 'none'; frame-ancestors 'none'",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "origin-agent-cluster": "?1",
  "permissions-policy": "camera=(), geolocation=(), microphone=()",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-dns-prefetch-control": "off",
  "x-download-options": "noopen",
  "x-frame-options": "DENY",
  "x-permitted-cross-domain-policies": "none",
  "x-xss-protection": "0",
}

const pick = (headers: Record<string, string>) =>
  Object.fromEntries(Object.keys(SECURITY).map((key) => [key, headers[key]]))

test("every route and the /api/health fast path send the same security headers, and the Scalar page its own policy", async () => {
  const { root, health, healthHead, docs } = await runProbe(SECURITY_PROBE)

  for (const res of [root, health, healthHead]) {
    expect(res.status).toBe(200)
    expect(pick(res.headers)).toEqual(SECURITY)
    expect(res.headers["strict-transport-security"]).toBeUndefined()
    expect(res.headers["x-powered-by"]).toBeUndefined()
  }

  expect(docs.status).toBe(200)
  const { "content-security-policy-report-only": docsPolicy, ...docsRest } = pick(docs.headers)
  const { "content-security-policy-report-only": _, ...rest } = SECURITY
  expect(docsRest).toEqual(rest)
  const servedModule = docs.body.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1]
  expect(servedModule).toContain("createApiReference")
  const servedHash = new Bun.CryptoHasher("sha256").update(servedModule!).digest("base64")
  expect(docsPolicy).toStartWith("base-uri 'none'; connect-src 'self'; default-src 'none'; ")
  expect(docsPolicy).toContain(`script-src 'sha256-${servedHash}' https://cdn.jsdelivr.net;`)
  expect(docsPolicy).toContain("frame-ancestors 'none'")
})

const ROUTES_PROBE = `
import options, { routes } from "./src/index"

const server = Bun.serve(options as Parameters<typeof Bun.serve>[0])
const spec = await (await fetch(server.url + "api/openapi.json")).json()
server.stop(true)
const exposed = routes.routes
  .filter((route) => route.method !== "ALL" && route.path.startsWith("/api/"))
  .map((route) => route.method + " " + route.path.replace(/:(\\w+)/g, "{$1}"))
console.log(JSON.stringify({ exposed: [...new Set(exposed)], spec }))
`

type Spec = {
  components?: { schemas?: Record<string, SchemaNode> }
  paths: Record<string, Record<string, Operation>>
}
type SchemaNode = {
  $ref?: string
  allOf?: SchemaNode[]
  anyOf?: SchemaNode[]
  example?: unknown
  examples?: unknown
  items?: SchemaNode
  oneOf?: SchemaNode[]
  properties?: Record<string, SchemaNode>
  type?: string | string[]
}
type Media = { example?: unknown; examples?: unknown; schema?: SchemaNode }
type Operation = {
  parameters?: {
    example?: unknown
    examples?: unknown
    in: string
    name: string
    schema?: SchemaNode
  }[]
  requestBody?: { content?: Record<string, Media> }
  responses?: Record<string, { content?: Record<string, Media> }>
}

// WHY: the routes with no spec entry on purpose, each with its reason; a route that gains one leaves this list.
const UNDOCUMENTED: Record<string, string> = {
  "GET /api/auth/*": "Better Auth's own handler, which documents its endpoints itself",
  "GET /api/auth/get-session": "Better Auth's own handler, which documents its endpoints itself",
  "GET /api/docs": "the reference page that renders the spec",
  "GET /api/openapi.json": "the spec itself",
  "POST /api/agents/sign-in-as": "a local-only sign-in for agents, which answers a redirect",
  "POST /api/auth/*": "Better Auth's own handler, which documents its endpoints itself",
}

const operations = (spec: Spec) =>
  Object.entries(spec.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, op]) => ({
      op,
      route: `${method.toUpperCase()} ${path}`,
    })),
  )

// WHY: a field counts as documented when it, or any schema or media type above it, carries an example.
const unexampled = (spec: Spec): string[] => {
  const missing = new Set<string>()
  const walk = (node: SchemaNode | undefined, where: string): void => {
    if (!node || node.example !== undefined || node.examples !== undefined) return
    if (node.$ref) return walk(spec.components?.schemas?.[node.$ref.split("/").at(-1)!], where)
    const branches = node.allOf ?? node.anyOf ?? node.oneOf
    if (branches) return branches.forEach((branch) => walk(branch, where))
    if (node.type === "null") return
    if (node.properties) {
      for (const [key, value] of Object.entries(node.properties)) walk(value, `${where}.${key}`)
      return
    }
    if (node.items) return walk(node.items, `${where}[]`)
    missing.add(where)
  }
  const walkMedia = (content: Record<string, Media> | undefined, where: string) => {
    for (const media of Object.values(content ?? {})) {
      if (media.example === undefined && media.examples === undefined) walk(media.schema, where)
    }
  }
  for (const { op, route } of operations(spec)) {
    for (const param of op.parameters ?? []) {
      if (param.example === undefined && param.examples === undefined) {
        walk(param.schema, `${route} ${param.in}:${param.name}`)
      }
    }
    walkMedia(op.requestBody?.content, `${route} body`)
    for (const [status, response] of Object.entries(op.responses ?? {})) {
      walkMedia(response.content, `${route} ${status}`)
    }
  }
  return [...missing].toSorted()
}

test("every route the API exposes under /api has a spec entry, but the ones listed on purpose", async () => {
  const { exposed, spec } = (await runProbe(ROUTES_PROBE)) as { exposed: string[]; spec: Spec }
  const documented = new Set(operations(spec).map(({ route }) => route))
  expect(exposed.filter((route) => !documented.has(route) && !UNDOCUMENTED[route])).toEqual([])
  expect(
    Object.keys(UNDOCUMENTED).filter((route) => !exposed.includes(route) || documented.has(route)),
  ).toEqual([])
})

test("the WebSocket upgrade route lists its 101 alone, with no JSON error response", async () => {
  const { spec } = (await runProbe(ROUTES_PROBE)) as { spec: Spec }
  expect(Object.keys(spec.paths["/api/health/ws"]?.get?.responses ?? {})).toEqual(["101"])
})

test("every request and response field in the spec carries an example", async () => {
  const { spec } = (await runProbe(ROUTES_PROBE)) as { spec: Spec }
  expect(unexampled(spec)).toEqual([])
})

test("vercel.json holds no crons, which would run each job twice, and each schedule names the method its route takes", async () => {
  expect(Object.keys(vercel)).not.toContain("crons")
  const { exposed } = (await runProbe(ROUTES_PROBE)) as { exposed: string[] }
  for (const { path, requestMethod } of Object.values(vercel.schedules)) {
    expect(exposed).toContain(`${requestMethod} ${path}`)
  }
})

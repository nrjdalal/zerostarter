import { expect, test } from "bun:test"

import { fromRoot } from "../../../root"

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

const { exposed, spec } = (() => {
  const proc = Bun.spawnSync([process.execPath, "-e", ROUTES_PROBE], {
    cwd: fromRoot("api/hono"),
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      NODE_ENV: "test",
      PORT: "0",
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
    },
    stderr: "inherit",
  })
  // WHY: logger() prints each request Hono sees to stdout, so the probe's answer is the last line.
  return JSON.parse(proc.stdout.toString().trim().split("\n").at(-1)!) as {
    exposed: string[]
    spec: Spec
  }
})()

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

test("every route the API exposes under /api has a spec entry, but the ones listed on purpose", () => {
  const documented = new Set(operations(spec).map(({ route }) => route))
  expect(exposed.filter((route) => !documented.has(route) && !UNDOCUMENTED[route])).toEqual([])
  expect(
    Object.keys(UNDOCUMENTED).filter((route) => !exposed.includes(route) || documented.has(route)),
  ).toEqual([])
})

test("the WebSocket upgrade route lists its 101 alone, with no JSON error response", () => {
  expect(Object.keys(spec.paths["/api/health/ws"]?.get?.responses ?? {})).toEqual(["101"])
})

test("every request and response field in the spec carries an example", () => {
  expect(unexampled(spec)).toEqual([])
})

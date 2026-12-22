import { expect, test } from "bun:test"

import { join } from "pathe"

import { fromRoot } from "../../../../root"

const API = fromRoot("api/hono")
const ROUTERS = join(API, "src/routers")

const PROBE = `
import { Hono } from "hono"
import { routes } from "./src/index"

const wildcards = [...new Set(routes.routes.filter((r) => r.path.endsWith("*")).map((r) => r.method + " " + r.path))]

const probe = new Hono()
let hits: string[] = []
for (const route of wildcards) {
  const [method, path] = route.split(" ")
  probe.on(method, path, async (_c, next) => {
    hits.push(route)
    await next()
  })
}
probe.notFound((c) => c.text(""))

const out: Record<string, string[]> = {}
for (const route of wildcards) {
  const [method, path] = route.split(" ")
  const prefix = path.replace(/\\/?\\*$/, "")
  out[route] = []
  for (const tail of ["", "/a", "/a/b/c"]) {
    hits = []
    await probe.request(prefix + tail, { method: method === "ALL" ? "GET" : method })
    if (hits.includes(route)) out[route].push(tail)
  }
}
console.log(JSON.stringify(out))
`

test("every wildcard route matches its prefix itself, a one-segment path and a deep path below it", async () => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: API,
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      NODE_ENV: "test",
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
  const tails = ["", "/a", "/a/b/c"]
  const found = JSON.parse(out)
  expect(found).toEqual({
    // WHY: a generated admin router adds its own wildcard, so a route not listed below is held to the same tails.
    ...Object.fromEntries(Object.keys(found).map((route) => [route, tails])),
    "ALL /*": tails,
    "ALL /api/agents/*": tails,
    "ALL /api/auth/organization/*": tails,
    "ALL /api/v1/*": tails,
    "ALL /api/v1/admin/*": tails,
    "ALL /api/v1/admin/allowlist/*": tails,
    "ALL /api/v1/admin/waitlist/*": tails,
    "ALL /api/waitlist/*": tails,
    "GET /api/auth/*": tails,
    "POST /api/auth/*": tails,
  })
})

test("every top-level router file is mounted, in index.ts or by another router", async () => {
  const files = (await Array.fromAsync(new Bun.Glob("*.ts").scan(ROUTERS))).filter(
    (file) => file !== "index.ts",
  )
  const sources = await Promise.all(
    [join(API, "src/index.ts"), ...files.map((file) => join(ROUTERS, file))].map((path) =>
      Bun.file(path).text(),
    ),
  )
  const unmounted = files.filter((file) => {
    const camel = file.replace(/\.ts$/, "").replace(/-(\w)/g, (_, c: string) => c.toUpperCase())
    const mount = new RegExp(`\\.route\\("[^"]*", ${camel}Router\\)`)
    return !sources.some((source) => mount.test(source))
  })
  expect(unmounted).toEqual([])
})

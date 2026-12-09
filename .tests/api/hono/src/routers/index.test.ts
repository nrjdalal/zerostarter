import { expect, test } from "bun:test"

import { join } from "pathe"

const API = join(import.meta.dir, "../../../../../api/hono")

// Each wildcard route the routers register, mounted where index.ts mounts it, is matched against its prefix itself, a one-segment path and a deep path by Hono's own router; a probe handler records every wildcard route a request reaches.
const PROBE = `
import { Hono } from "hono"
import { agentsRouter, authRouter, v1Router, waitlistRouter } from "./src/routers"

const api = new Hono()
  .route("/api/agents", agentsRouter)
  .route("/api/auth", authRouter)
  .route("/api/v1", v1Router)
  .route("/api/waitlist", waitlistRouter)
const wildcards = [...new Set(api.routes.filter((r) => r.path.endsWith("*")).map((r) => r.method + " " + r.path))]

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
  expect(JSON.parse(out)).toEqual({
    "ALL /api/agents/*": tails,
    "ALL /api/v1/*": tails,
    "ALL /api/v1/admin/*": tails,
    "ALL /api/v1/admin/allowlist/*": tails,
    "ALL /api/v1/admin/waitlist/*": tails,
    "ALL /api/waitlist/*": tails,
    "GET /api/auth/*": tails,
    "POST /api/auth/*": tails,
  })
})

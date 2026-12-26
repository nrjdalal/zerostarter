import { expect, test } from "bun:test"

import { probe } from "../../../../probe"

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
  const { answer, err } = await probe(PROBE)
  expect(err).toBe("")
  const tails = ["", "/a", "/a/b/c"]
  expect(answer).toEqual({
    // WHY: a generated admin router adds its own wildcard, so a route not listed below is held to the same tails.
    ...Object.fromEntries(Object.keys(answer).map((route) => [route, tails])),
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

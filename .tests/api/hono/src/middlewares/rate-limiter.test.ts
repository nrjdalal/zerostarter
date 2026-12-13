import { describe, expect, test } from "bun:test"

import { join } from "pathe"

const API = join(import.meta.dir, "../../../../../api/hono")

// Each row sends two requests through a fresh limiter of 1 per window, from the peer address Bun would report and with the headers given; the second answers 429 exactly when both requests share one bucket.
const PROBE = `
import { Hono } from "hono"
import { createRateLimiter } from "./src/middlewares/rate-limiter"

type Hit = { peer?: string; headers?: Record<string, string> }
const server = (peer?: string) =>
  peer === undefined ? undefined : { requestIP: () => ({ address: peer, family: peer.includes(":") ? "IPv6" : "IPv4", port: 1 }) }
const status = async (app: Hono, { peer, headers = {} }: Hit) =>
  (await app.request("/", { headers }, server(peer))).status

const rows: Record<string, [Hit, Hit]> = JSON.parse(process.argv.at(-1)!)
const out: Record<string, number> = {}
for (const [name, [first, second]] of Object.entries(rows)) {
  const app = new Hono().use(createRateLimiter({ limit: 1 })).get("/", (c) => c.text("ok"))
  await status(app, first)
  out[name] = await status(app, second)
}
console.log(JSON.stringify(out))
`

const probe = async (rows: Record<string, [object, object]>, env: Record<string, string> = {}) => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE, JSON.stringify(rows)], {
    cwd: API,
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      NODE_ENV: "test",
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
      ...env,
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
  return JSON.parse(out) as Record<string, number>
}

describe("the rate limiter keys an anonymous request on the client's address", () => {
  test("off a platform, the socket peer comes first and a forwarded header names the client only behind a proxy", async () => {
    expect(
      await probe({
        "a client Cloudflare fronts is one bucket across its edges": [
          { headers: { "cf-connecting-ip": "9.9.9.9" }, peer: "173.245.48.1" },
          { headers: { "cf-connecting-ip": "9.9.9.9" }, peer: "173.245.48.2" },
        ],
        "a mapped IPv4 peer is its IPv4 address": [{ peer: "::ffff:8.8.8.8" }, { peer: "8.8.8.8" }],
        "a peer outside Cloudflare can't claim its header": [
          { headers: { "cf-connecting-ip": "9.9.9.9" }, peer: "8.8.8.8" },
          { headers: { "cf-connecting-ip": "9.9.9.9" }, peer: "8.8.4.4" },
        ],
        "a private peer forwards its client's address": [
          { headers: { "x-forwarded-for": "9.9.9.9" }, peer: "127.0.0.1" },
          { headers: { "x-forwarded-for": "1.1.1.1" }, peer: "127.0.0.1" },
        ],
        "a public peer is its own bucket, whatever header it sends": [
          { headers: { "x-forwarded-for": "9.9.9.9" }, peer: "8.8.8.8" },
          { headers: { "x-forwarded-for": "1.1.1.1" }, peer: "8.8.8.8" },
        ],
        "requests with no attributable address share one bucket": [{ peer: "127.0.0.1" }, {}],
      }),
    ).toEqual({
      "a client Cloudflare fronts is one bucket across its edges": 429,
      "a mapped IPv4 peer is its IPv4 address": 429,
      "a peer outside Cloudflare can't claim its header": 200,
      "a private peer forwards its client's address": 200,
      "a public peer is its own bucket, whatever header it sends": 429,
      "requests with no attributable address share one bucket": 429,
    })
  })

  test("on Vercel, the address it stamps in x-real-ip names the bucket", async () => {
    expect(
      await probe(
        {
          "x-real-ip outranks x-forwarded-for": [
            { headers: { "x-forwarded-for": "1.1.1.1", "x-real-ip": "9.9.9.9" } },
            { headers: { "x-forwarded-for": "8.8.8.8", "x-real-ip": "9.9.9.9" } },
          ],
        },
        { VERCEL: "1" },
      ),
    ).toEqual({ "x-real-ip outranks x-forwarded-for": 429 })
  })
})

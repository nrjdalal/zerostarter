import { describe, expect, test } from "bun:test"

import { join } from "pathe"

const API = join(import.meta.dir, "../../../../api/hono")

const ENV = {
  BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
  HONO_RATE_LIMIT: "1",
  NODE_ENV: "production",
  SKIP_ENV_VALIDATION: "true",
  TRUSTED_PROXIES: "",
  VERCEL: "",
}

const RESOLVE = `
import { Hono } from "hono"
import { clientIp } from "@packages/rate-limit"

type Row = { peer?: string; headers?: Record<string, string> }
const server = (peer?: string) =>
  peer === undefined ? undefined : { requestIP: () => ({ address: peer, family: peer.includes(":") ? "IPv6" : "IPv4", port: 1 }) }
const app = new Hono().use(clientIp).get("/", (c) => c.text(c.req.header("x-client-ip") ?? ""))
const rows: Record<string, Row> = JSON.parse(process.argv.at(-1)!)
const out: Record<string, string> = {}
for (const [name, { peer, headers = {} }] of Object.entries(rows))
  out[name] = await (await app.request("/", { headers }, server(peer))).text()
console.log(JSON.stringify(out))
`

const LIMIT = `
import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"
import { clientIp, rateLimit } from "@packages/rate-limit"

type Hit = { peer: string; user?: string }
const server = (peer: string) => ({ requestIP: () => ({ address: peer, family: "IPv4", port: 1 }) })
const rows: Record<string, { factor?: number; hits: Hit[] }> = JSON.parse(process.argv.at(-1)!)
const out: Record<string, unknown> = {}
for (const [name, { factor, hits }] of Object.entries(rows)) {
  const app = new Hono<{ Variables: { user?: string } }>()
    .use(clientIp)
    .use(async (c, next) => {
      c.set("user", c.req.header("x-test-user"))
      await next()
    })
    .use(rateLimit({ by: (c) => c.get("user"), factor }))
    .get("/", (c) => c.text("ok"))
  app.onError((error, c) => c.json({ message: error.message }, error instanceof HTTPException ? error.status : 500))
  const statuses: number[] = []
  for (const { peer, user } of hits) {
    const response = await app.request("/", { headers: user ? { "x-test-user": user } : {} }, server(peer))
    statuses.push(response.status)
    if (response.status === 429)
      out[name + ", the 429"] = { body: await response.json(), retryAfter: response.headers.has("retry-after") }
  }
  out[name] = statuses
}
console.log(JSON.stringify(out))
`

// WHY: Vercel runs the API on Bun through the Node adapter (api/hono/vercel.json bunVersion, lib/server.ts).
const NODE_ADAPTER = `
import { createAdaptorServer } from "@hono/node-server"
import { Hono } from "hono"
import { clientIp } from "@packages/rate-limit"

const app = new Hono().use(clientIp).get("/", (c) => c.text(c.req.header("x-client-ip") ?? ""))
const server = createAdaptorServer({ fetch: app.fetch })
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
const response = await fetch("http://127.0.0.1:" + server.address().port + "/", {
  headers: { "x-client-ip": "9.9.9.9", "x-real-ip": "8.8.8.8" },
})
console.log(JSON.stringify(await response.text()))
server.close()
`

const run = async (argv: string[], env: Record<string, string> = {}) => {
  const proc = Bun.spawn(argv, {
    cwd: API,
    env: { ...process.env, ...ENV, ...env },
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
  return JSON.parse(out)
}

const resolve = (rows: Record<string, object>, env: Record<string, string> = {}) =>
  run([process.execPath, "-e", RESOLVE, JSON.stringify(rows)], env)

describe("clientIp resolves the client address once, from the socket peer and listed proxies", () => {
  test("with no proxy listed, the socket peer is the client", async () => {
    expect(
      await resolve({
        "a Cloudflare edge peer whose ranges aren't listed": {
          headers: { "cf-connecting-ip": "8.8.8.8", "x-forwarded-for": "8.8.8.8" },
          peer: "173.245.48.1",
        },
        "a Docker port's gateway peer": {
          headers: { "x-forwarded-for": "9.9.9.9" },
          peer: "172.17.0.1",
        },
        "a loopback peer": { peer: "127.0.0.1" },
        "a mapped IPv4 peer": { peer: "::ffff:8.8.8.8" },
        "a public peer with a client-sent x-client-ip": {
          headers: { "x-client-ip": "9.9.9.9" },
          peer: "8.8.8.8",
        },
        "a public peer with a forwarded header": {
          headers: { "x-forwarded-for": "9.9.9.9" },
          peer: "8.8.8.8",
        },
        "no peer and no header": {},
      }),
    ).toEqual({
      "a Cloudflare edge peer whose ranges aren't listed": "173.245.48.1",
      "a Docker port's gateway peer": "172.17.0.1",
      "a loopback peer": "127.0.0.1",
      "a mapped IPv4 peer": "8.8.8.8",
      "a public peer with a client-sent x-client-ip": "8.8.8.8",
      "a public peer with a forwarded header": "8.8.8.8",
      "no peer and no header": "",
    })
  })

  test("behind a listed proxy, the forwarded chain names the client, read from the right", async () => {
    expect(
      await resolve(
        {
          "a proxy that appends": {
            headers: { "x-forwarded-for": "9.9.9.9, 8.8.8.8" },
            peer: "172.18.0.5",
          },
          "a proxy that replaces": {
            headers: { "x-forwarded-for": "8.8.8.8" },
            peer: "172.18.0.5",
          },
        },
        { TRUSTED_PROXIES: "172.16.0.0/12" },
      ),
    ).toEqual({ "a proxy that appends": "8.8.8.8", "a proxy that replaces": "8.8.8.8" })
    expect(
      await resolve(
        {
          "a listed Cloudflare range": {
            headers: { "x-forwarded-for": "9.9.9.9, 8.8.8.8" },
            peer: "173.245.48.1",
          },
        },
        { TRUSTED_PROXIES: "173.245.48.0/20" },
      ),
    ).toEqual({ "a listed Cloudflare range": "8.8.8.8" })
    expect(
      await resolve(
        {
          "the e2e suite on loopback": {
            headers: { "x-forwarded-for": "1.2.3.4" },
            peer: "127.0.0.1",
          },
        },
        { TRUSTED_PROXIES: "127.0.0.1" },
      ),
    ).toEqual({ "the e2e suite on loopback": "1.2.3.4" })
  })

  test("with a proxy listed, resolves no address without a socket peer", async () => {
    expect(
      await resolve(
        { "no socket peer": { headers: { "x-forwarded-for": "1.2.3.4" } } },
        { TRUSTED_PROXIES: "172.16.0.0/12" },
      ),
    ).toEqual({ "no socket peer": "" })
  })

  test("on Vercel, x-real-ip names the client", async () => {
    expect(
      await resolve(
        {
          "Vercel's own header": {
            headers: { "x-forwarded-for": "9.9.9.9", "x-real-ip": "8.8.8.8" },
          },
        },
        { VERCEL: "1" },
      ),
    ).toEqual({ "Vercel's own header": "8.8.8.8" })
  })

  test("on the Node adapter Vercel runs, the resolved address replaces a client-sent x-client-ip", async () => {
    expect(await run([process.execPath, "-e", NODE_ADAPTER], { VERCEL: "1" })).toBe("8.8.8.8")
  })
})

describe("rateLimit keys each request on its user, else the client address", () => {
  test("one bucket per address, one per user, and the factor raises the limit", async () => {
    expect(
      await run([
        process.execPath,
        "-e",
        LIMIT,
        JSON.stringify({
          "one address": { hits: [{ peer: "8.8.8.8" }, { peer: "8.8.8.8" }] },
          "one user from two addresses": {
            hits: [
              { peer: "8.8.8.8", user: "u1" },
              { peer: "8.8.4.4", user: "u1" },
            ],
          },
          "one user with factor 2": {
            factor: 2,
            hits: [
              { peer: "8.8.8.8", user: "u1" },
              { peer: "8.8.8.8", user: "u1" },
              { peer: "8.8.8.8", user: "u1" },
            ],
          },
          "two addresses": { hits: [{ peer: "8.8.8.8" }, { peer: "8.8.4.4" }] },
        }),
      ]),
    ).toEqual({
      "one address": [200, 429],
      "one address, the 429": { body: { message: "Too Many Requests" }, retryAfter: true },
      "one user from two addresses": [200, 429],
      "one user from two addresses, the 429": {
        body: { message: "Too Many Requests" },
        retryAfter: true,
      },
      "one user with factor 2": [200, 200, 429],
      "one user with factor 2, the 429": {
        body: { message: "Too Many Requests" },
        retryAfter: true,
      },
      "two addresses": [200, 200],
    })
  })
})

import { expect, test } from "bun:test"

import { fromRoot } from "../../../../root"

const API = fromRoot("api/hono")

const ORGANIZATIONS = `
import { features } from "@packages/config/site"

import { routes } from "./src/index"

const out: Record<string, number> = {}
for (const on of [false, true]) {
  features.organizations = on
  const res = await routes.request("/api/auth/organization/list")
  out[on ? "on" : "off"] = res.status
}
console.log(JSON.stringify(out))
`

const run = async (probe: string, env: Record<string, string> = {}) => {
  const proc = Bun.spawn([process.execPath, "-e", probe], {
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
  const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited])
  expect(code).toBe(0)
  return JSON.parse(out.trim().split("\n").at(-1)!)
}

test("the organization routes 404 while features.organizations is off, and reach Better Auth while it is on", async () => {
  const status = await run(ORGANIZATIONS)
  expect(status.off).toBe(404)
  expect(status.on).not.toBe(404)
})

const DOCS = `
import { features } from "@packages/config/site"

import { routes } from "./src/index"

const auth = ["/api/auth/open-api/generate-schema", "/api/auth/reference"]
const pages = [...auth, "/api/docs", "/api/openapi.json"]
const status = async (path: string, method = "GET") =>
  (await routes.request(path, { method })).status

features.apiDocs = false
const off = []
for (const page of pages) off.push(await status(page))
for (const page of auth) off.push(await status(page + "/"), await status(page, "HEAD"))
features.apiDocs = true
const on = []
for (const page of pages) on.push(await status(page))
console.log(JSON.stringify({ off, on }))
`

test("the API docs setting covers every docs page", async () => {
  const { off, on } = await run(DOCS)
  expect(off).toEqual(Array(8).fill(404))
  expect(on).toEqual(Array(4).fill(200))
})

const signIn = (cases: string, env: Record<string, string> = {}) =>
  run(
    `
import { routes } from "./src/index"

const countedApart = async (id: string, visitor: (n: number) => { peer?: string } & Record<string, string>) => {
  let refused = false
  for (let n = 1; n <= 5; n++) {
    const { peer, ...sent } = visitor(n)
    const headers = { "content-type": "application/json", origin: "https://web.example", ...sent }
    const request = new Request("https://api.example/api/auth/sign-in/" + id, { body: "{}", headers, method: "POST" })
    const server = peer ? { requestIP: () => ({ address: peer }) } : {}
    if ((await routes.fetch(request, server)).status === 429) refused = true
  }
  return !refused
}
const PROXY = "172.18.0.2"
console.log(JSON.stringify({ ${cases} }))
`,
    {
      FLY_APP_NAME: "",
      HONO_APP_URL: "https://api.example",
      HONO_CLIENT_IP_HEADER: "",
      HONO_RATE_LIMIT: "1000",
      HONO_TRUSTED_ORIGINS: "https://web.example",
      NODE_ENV: "production",
      POSTGRES_URL: "postgres://made:up@127.0.0.1:1/up",
      RAILWAY_PROJECT_ID: "",
      RENDER: "",
      SKIP_ENV_VALIDATION: "",
      ...env,
    },
  )

test("sign-in reads the visitor's address from the named header", async () => {
  const cases = `
    named: await countedApart("named", (n) => ({ peer: PROXY, "x-forwarded-for": "203.0.113." + n + ", 198.51.100.7", "x-real-ip": "203.0.113." + n })),
    oneVisitor: await countedApart("one-visitor", (n) => ({ peer: PROXY, "x-forwarded-for": "203.0.113." + n, "x-real-ip": "203.0.113.1" })),
    notSent: await countedApart("not-sent", (n) => ({ peer: PROXY, "x-forwarded-for": "203.0.113." + n })),
  `
  expect(await signIn(cases, { HONO_CLIENT_IP_HEADER: "X-Real-IP" })).toEqual({
    named: true,
    notSent: true,
    oneVisitor: false,
  })
})

test("a known host's header is read after x-forwarded-for", async () => {
  for (const [variable, header] of [
    ["FLY_APP_NAME", "fly-client-ip"],
    ["RAILWAY_PROJECT_ID", "x-real-ip"],
    ["RENDER", "cf-connecting-ip"],
  ] as const) {
    const cases = `
      host: await countedApart("host", (n) => ({ peer: PROXY, "x-forwarded-for": "203.0.113." + n + ", 198.51.100.7", "${header}": "203.0.113." + n })),
      oneAddress: await countedApart("one-address", (n) => ({ peer: PROXY, "x-forwarded-for": "203.0.113." + n, "${header}": "203.0.113.1" })),
    `
    const alone = `alone: await countedApart("alone", (n) => ({ "${header}": "203.0.113." + n })),`
    expect(await signIn(cases + alone, { [variable]: "made-up" })).toEqual({
      alone: true,
      host: true,
      oneAddress: true,
    })
    expect(await signIn(alone)).toEqual({ alone: false })
  }
})

test("a visitor with no header is counted by the connection's address", async () => {
  const cases = `
    apart: await countedApart("apart", (n) => ({ peer: "203.0.113." + n })),
    oneVisitor: await countedApart("one-visitor", () => ({ peer: "203.0.113.1" })),
    vercel: await countedApart("vercel", (n) => ({ "x-forwarded-for": "203.0.113." + n })),
  `
  expect(await signIn(cases)).toEqual({ apart: true, oneVisitor: false, vercel: true })
})

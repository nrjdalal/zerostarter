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

const run = async (probe: string) => {
  const proc = Bun.spawn([process.execPath, "-e", probe], {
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

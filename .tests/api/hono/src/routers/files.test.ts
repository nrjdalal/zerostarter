import { expect, test } from "bun:test"

import { join } from "pathe"

import { PUBLIC_FILES_ROUTE } from "../../../../../packages/auth/src/user-image"

const API = join(import.meta.dir, "../../../../../api/hono")

// WHY: the router matched as it is mounted, so no name beside an id reaches the public read
const PROBE = `
import { publicFilesRouter } from "@/routers/files"

const paths = ["/private", "/private/x", "/user-avatar", "/nobody", "/01990001-0000-7000-8000-000000000000", "/3f8b1c2e-9a1b-4d5e-8f70-1a2b3c4d5e6f"]
console.log(JSON.stringify(paths.filter((path) => publicFilesRouter.router.match("GET", path)[0].length > 0)))
`

test("the public read takes a v4 UUID alone", async () => {
  expect(PUBLIC_FILES_ROUTE).toBe("/v1/files")
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: API,
    env: { ...process.env, NODE_ENV: "test", SKIP_ENV_VALIDATION: "true" },
    stderr: "inherit",
    stdout: "pipe",
  })
  const out = await new Response(proc.stdout).text()
  expect(await proc.exited).toBe(0)
  expect(JSON.parse(out.trim().split("\n").at(-1)!)).toEqual([
    "/3f8b1c2e-9a1b-4d5e-8f70-1a2b3c4d5e6f",
  ])
})

// WHY: an SVG is refused after the limiter counted it, so no database or stored file takes part
const LIMIT = `
import { Hono } from "hono"

import { userFilesRouter } from "@/routers/files"

const app = new Hono()
  .use("*", async (c, next) => {
    c.set("session", { userId: "one" })
    c.set("user", { id: "one" })
    await next()
  })
  .route("/", userFilesRouter)
const statuses = []
for (let upload = 0; upload < 11; upload++) {
  const body = new FormData()
  body.set("file", new File(["<svg/>"], "a.svg", { type: "image/svg+xml" }))
  body.set("preset", "user-avatar")
  statuses.push((await app.request("/", { body, method: "POST" })).status)
}
console.log(JSON.stringify(statuses))
`

test("the 11th avatar upload inside the window gets a 429", async () => {
  const proc = Bun.spawn([process.execPath, "-e", LIMIT], {
    cwd: API,
    env: { ...process.env, NODE_ENV: "local", SKIP_ENV_VALIDATION: "true" },
    stderr: "inherit",
    stdout: "pipe",
  })
  const out = await new Response(proc.stdout).text()
  expect(await proc.exited).toBe(0)
  expect(JSON.parse(out.trim().split("\n").at(-1)!)).toEqual([...Array(10).fill(415), 429])
})

// WHY: a public address, since the limiter gives each request of a reserved one its own key
const GLOBAL = `
import { routes } from "@/index"

const statuses = []
for (let request = 0; request < 4; request++) {
  const path = "/api/v1/files/3f8b1c2e-9a1b-4d5e-8f70-1a2b3c4d5e6f"
  const headers = { "x-forwarded-for": "8.8.8.8" }
  statuses.push((await routes.request(path, { headers, method: "DELETE" })).status)
}
console.log(JSON.stringify([statuses[0], statuses.at(-1)]))
process.exit(0)
`

test("a write on a file's path counts against the API's own limit", async () => {
  const proc = Bun.spawn([process.execPath, "-e", GLOBAL], {
    cwd: API,
    env: {
      ...process.env,
      HONO_APP_URL: "http://localhost:4000",
      HONO_RATE_LIMIT: "3",
      HONO_RATE_LIMIT_WINDOW_MS: "60000",
      HONO_TRUSTED_ORIGINS: "http://localhost:3000",
      NODE_ENV: "local",
      SKIP_ENV_VALIDATION: "true",
    },
    stderr: "inherit",
    stdout: "pipe",
  })
  const out = await new Response(proc.stdout).text()
  expect(await proc.exited).toBe(0)
  const [first, last] = JSON.parse(out.trim().split("\n").at(-1)!)
  expect(first).not.toBe(429)
  expect(last).toBe(429)
})

const SEND = `
import { Hono } from "hono"

import { sendFile } from "@/routers/files"

const store = { download: async (key) => ({ size: 1, stream: () => key }), head: async () => ({ size: 1 }) }
const row = { key: "user/a/v1-user-avatar-id", mimeTypes: ["image/avif", "image/webp"] }
const app = new Hono().get("/", (c) => sendFile(c, store as never, row, "no-store"))
const out = []
for (const accept of ["image/avif,image/webp,*/*", "image/webp", "*/*", "image/avif;q=0.9", "image/avif;q=0, image/webp"]) {
  const res = await app.request("/", { headers: { accept } })
  out.push([res.headers.get("content-type"), res.headers.get("vary"), await res.text()])
}
console.log(JSON.stringify(out))
`

test("a read serves the type its Accept names, else the last", async () => {
  const proc = Bun.spawn([process.execPath, "-e", SEND], {
    cwd: API,
    env: { ...process.env, NODE_ENV: "test", SKIP_ENV_VALIDATION: "true" },
    stderr: "inherit",
    stdout: "pipe",
  })
  const out = await new Response(proc.stdout).text()
  expect(await proc.exited).toBe(0)
  const answer = (type: string) => [`image/${type}`, "Accept", `user/a/v1-user-avatar-id.${type}`]
  expect(JSON.parse(out.trim().split("\n").at(-1)!)).toEqual([
    answer("avif"),
    answer("webp"),
    answer("webp"),
    answer("avif"),
    answer("webp"),
  ])
})

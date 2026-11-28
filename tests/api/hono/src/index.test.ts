import { expect, test } from "bun:test"
import { join } from "node:path"

const API = join(import.meta.dir, "../../../../api/hono")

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
  get: await ask("GET", { origin: "https://elsewhere.example" }),
  head: await ask("HEAD"),
  preflight: await ask("OPTIONS", { origin: "https://app.example", "access-control-request-method": "GET" }),
  post: await ask("POST"),
}
server.stop(true)
console.log(JSON.stringify(out))
`

test("Bun answers GET /api/health from any origin, and the preflight and other methods still reach Hono", async () => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: API,
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      HONO_TRUSTED_ORIGINS: "https://app.example",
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
  const { get, head, preflight, post } = JSON.parse(out.trim().split("\n").at(-1)!)

  expect(get.status).toBe(200)
  expect(JSON.parse(get.body)).toEqual({
    data: { message: "ok", version: expect.any(String), environment: "test" },
  })
  // public and fixed, so any origin reads it, but not with credentials, which a wildcard origin refuses
  expect(get.headers["access-control-allow-origin"]).toBe("*")
  expect(get.headers["access-control-allow-credentials"]).toBeUndefined()
  // answered before the rate limiter, so it carries none of its headers
  expect(get.headers["ratelimit-limit"]).toBeUndefined()
  expect(head.status).toBe(200)
  expect(head.headers["access-control-allow-origin"]).toBe("*")

  // cors() still answers the preflight with the trusted origin
  expect(preflight.status).toBe(204)
  expect(preflight.headers["access-control-allow-origin"]).toBe("https://app.example")
  expect(preflight.headers["access-control-allow-credentials"]).toBe("true")

  // a method the static route does not hold falls through to Hono: its 404 envelope, behind the rate limiter
  expect(post.status).toBe(404)
  expect(JSON.parse(post.body)).toEqual({ error: { code: "NOT_FOUND", message: "Not Found" } })
  expect(post.headers["ratelimit-limit"]).toBeDefined()
}, 15_000)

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
  trusted: await ask("GET", { origin: "https://admin.example" }),
  untrusted: await ask("GET", { origin: "https://elsewhere.example" }),
  none: await ask("GET"),
  head: await ask("HEAD", { origin: "https://app.example" }),
  preflight: await ask("OPTIONS", { origin: "https://app.example", "access-control-request-method": "GET" }),
  post: await ask("POST"),
}
server.stop(true)
console.log(JSON.stringify(out))
`

test("Bun answers GET /api/health before Hono, as cors() would, and the preflight and other methods still reach Hono", async () => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: API,
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      HONO_TRUSTED_ORIGINS: "https://app.example,https://admin.example",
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
  const { trusted, untrusted, none, head, preflight, post } = JSON.parse(
    out.trim().split("\n").at(-1)!,
  )

  for (const res of [trusted, untrusted, none]) {
    expect(res.status).toBe(200)
    expect(JSON.parse(res.body)).toEqual({
      data: { environment: "test", message: "ok", version: expect.any(String) },
    })
    expect(res.headers["content-type"]).toBe("application/json")
    expect(res.headers.vary).toBe("Origin")
    // answered before the rate limiter, so it carries none of its headers
    expect(res.headers["ratelimit-limit"]).toBeUndefined()
  }

  // a trusted origin reads it with credentials, its own origin echoed, as cors() answers
  expect(trusted.headers["access-control-allow-origin"]).toBe("https://admin.example")
  expect(trusted.headers["access-control-allow-credentials"]).toBe("true")
  expect(trusted.headers["access-control-expose-headers"]).toBe("content-length")
  // any other origin, or none, gets no allow-origin, so a browser on another site cannot read it
  expect(untrusted.headers["access-control-allow-origin"]).toBeUndefined()
  expect(none.headers["access-control-allow-origin"]).toBeUndefined()

  expect(head.status).toBe(200)
  expect(head.headers["access-control-allow-origin"]).toBe("https://app.example")

  // cors() still answers the preflight with the trusted origin
  expect(preflight.status).toBe(204)
  expect(preflight.headers["access-control-allow-origin"]).toBe("https://app.example")
  expect(preflight.headers["access-control-allow-credentials"]).toBe("true")

  // a method the route does not hold falls through to Hono: its 404 envelope, behind the rate limiter
  expect(post.status).toBe(404)
  expect(JSON.parse(post.body)).toEqual({ error: { code: "NOT_FOUND", message: "Not Found" } })
  expect(post.headers["ratelimit-limit"]).toBeDefined()
}, 15_000)

const SECURITY_PROBE = `
import options from "./src/index"

const server = Bun.serve(options as Parameters<typeof Bun.serve>[0])
const ask = async (path: string, method = "GET") => {
  const res = await fetch(server.url + path, { method })
  return { status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() }
}
const out = {
  root: await ask(""),
  health: await ask("api/health"),
  healthHead: await ask("api/health", "HEAD"),
  docs: await ask("api/docs"),
}
server.stop(true)
console.log(JSON.stringify(out))
`

const SECURITY = {
  "content-security-policy-report-only": "default-src 'none'; frame-ancestors 'none'",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "origin-agent-cluster": "?1",
  "permissions-policy": "camera=(), geolocation=(), microphone=()",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-dns-prefetch-control": "off",
  "x-download-options": "noopen",
  "x-frame-options": "DENY",
  "x-permitted-cross-domain-policies": "none",
  "x-xss-protection": "0",
}

const pick = (headers: Record<string, string>) =>
  Object.fromEntries(Object.keys(SECURITY).map((key) => [key, headers[key]]))

test("every route and the /api/health fast path send the same security headers, and the Scalar page its own policy", async () => {
  const proc = Bun.spawn([process.execPath, "-e", SECURITY_PROBE], {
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
  const { root, health, healthHead, docs } = JSON.parse(out.trim().split("\n").at(-1)!)

  for (const res of [root, health, healthHead]) {
    expect(res.status).toBe(200)
    expect(pick(res.headers)).toEqual(SECURITY)
    expect(res.headers["strict-transport-security"]).toBeUndefined()
    expect(res.headers["x-powered-by"]).toBeUndefined()
  }

  expect(docs.status).toBe(200)
  const { "content-security-policy-report-only": docsPolicy, ...docsRest } = pick(docs.headers)
  const { "content-security-policy-report-only": _, ...rest } = SECURITY
  expect(docsRest).toEqual(rest)
  const servedModule = docs.body.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1]
  expect(servedModule).toContain("createApiReference")
  const servedHash = new Bun.CryptoHasher("sha256").update(servedModule!).digest("base64")
  expect(docsPolicy).toStartWith("base-uri 'none'; connect-src 'self'; default-src 'none'; ")
  expect(docsPolicy).toContain(`script-src 'sha256-${servedHash}' https://cdn.jsdelivr.net;`)
  expect(docsPolicy).toContain("frame-ancestors 'none'")
}, 15_000)

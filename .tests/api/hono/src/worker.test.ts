import { expect, test } from "bun:test"

import { findIp, hash, rateLimiter } from "../../../../api/hono/src/worker"

test("findIp reads the address Cloudflare sets, and nothing a client could send instead", () => {
  const request = (headers: Record<string, string>) => new Request("http://x/", { headers })
  expect(findIp(request({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "1.2.3.4" }))).toBe(
    "203.0.113.7",
  )
  expect(findIp(request({ "x-forwarded-for": "1.2.3.4" }))).toBe("")
})

test("hash gives one key per input", () => {
  expect(hash("key-a")).toBe(hash("key-a"))
  expect(hash("key-a")).not.toBe(hash("key-b"))
})

test("rateLimiter lets a request through while the binding allows its key, then answers with the handler", async () => {
  const keys: string[] = []
  let allowed = true
  const env = {
    RATE_LIMITER: {
      limit: async ({ key }: { key: string }) => (keys.push(key), { success: allowed }),
    },
  }
  const limit = rateLimiter({
    handler: () => new Response("slow down", { status: 429 }),
    keyGenerator: () => "ip:203.0.113.7",
  })
  const run = async () => {
    let passed = false
    const response = await limit({ env } as never, async () => {
      passed = true
    })
    return { passed, status: response?.status }
  }
  expect(await run()).toEqual({ passed: true, status: undefined })
  allowed = false
  expect(await run()).toEqual({ passed: false, status: 429 })
  expect(keys).toEqual(["ip:203.0.113.7", "ip:203.0.113.7"])
})

import { platform } from "@arcjet/env"
import { cloudflare, findIp } from "@arcjet/ip"
import { getConnInfo } from "@hono/bun"
import { env } from "@packages/env/api-hono"
import { hash } from "bun"
import type { Context } from "hono"
import { rateLimiter } from "hono-rate-limiter"

import { jsonError } from "@/lib/error"

const ipOptions = { platform: platform(process.env), proxies: [cloudflare()] }

// The address Bun accepted the connection from, or undefined where no Bun server is in the context (Vercel's Node adapter, a test). A dual-stack listener reports an IPv4 client as ::ffff:a.b.c.d, which the IP library rejects, so it is unwrapped.
const peerAddress = (c: Context): string | undefined => {
  try {
    const address = getConnInfo(c).remote.address
    return address?.startsWith("::ffff:") ? address.slice("::ffff:".length) : address
  } catch {
    return undefined
  }
}

const generateRateLimitKey = (
  c: Context,
  getUserId?: (c: Context) => string | undefined,
  getApiKey?: (c: Context) => string | undefined,
): string => {
  const userId = getUserId?.(c)
  if (userId) return `userid:${userId}`

  const apiKey = getApiKey?.(c)
  if (apiKey) return `apikey:${hash(apiKey).toString(16)}`

  // A request with no attributable address keys on "ip:", one bucket shared by all such requests.
  return `ip:${findIp({ headers: c.req.raw.headers, ip: peerAddress(c) }, ipOptions)}`
}

type RateLimiterConfig = {
  limit?: number
  windowMs?: number
  getUserId?: (c: Context) => string | undefined
  getApiKey?: (c: Context) => string | undefined
}

export const createRateLimiter = (config: RateLimiterConfig = {}) => {
  const { limit = 60, windowMs = 60000, getUserId, getApiKey } = config

  return rateLimiter({
    handler: (c) => jsonError(c, 429, "TOO_MANY_REQUESTS", "Too Many Requests"),
    keyGenerator: (c) => generateRateLimitKey(c, getUserId, getApiKey),
    limit,
    windowMs,
  })
}

export const rateLimiterMiddleware = createRateLimiter({
  limit: env.HONO_RATE_LIMIT,
  windowMs: env.HONO_RATE_LIMIT_WINDOW_MS,
})

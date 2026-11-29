import { cloudflare, findIp, parseProxies } from "@arcjet/ip"
import { env } from "@packages/env/api-hono"
import { hash } from "bun"
import type { Context } from "hono"
import { rateLimiter } from "hono-rate-limiter"

import { jsonError } from "@/lib/error"

const onVercel = process.env.VERCEL === "1"

const FIND_IP = onVercel
  ? { platform: "vercel" as const }
  : env.HONO_TRUST_CLOUDFLARE
    ? { proxies: parseProxies([cloudflare()]) }
    : undefined

const MAPPED = /(?<![\w:])::ffff:(?=\d{1,3}(?:\.\d{1,3}){3}(?![\w.:]))/gi
const unmap = (value: string | null) => value && value.replace(MAPPED, "")

function peerAddress(c: Context): string | undefined {
  if (onVercel) return
  const server = c.env as
    | { requestIP?: (request: Request) => { address: string } | null }
    | undefined
  const address = server?.requestIP?.(c.req.raw)?.address
  return address?.replace(MAPPED, "")
}

function clientIp(c: Context): string | undefined {
  const peer = peerAddress(c)
  const socket = peer && !PRIVATE_PEER.test(peer) ? { remoteAddress: peer } : undefined
  const { headers } = c.req.raw
  const unmapped = { get: (name: string) => unmap(headers.get(name)) } as Headers
  return findIp({ headers: unmapped, socket }, FIND_IP) || undefined
}

const PRIVATE_PEER =
  /^(?:127\.\d{1,3}|10\.\d{1,3}|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}$|^::1$/

function generateRateLimitKey(
  c: Context,
  getUserId?: (c: Context) => string | undefined,
  getApiKey?: (c: Context) => string | undefined,
): string | undefined {
  const userId = getUserId?.(c)
  if (userId) return `userid:${userId}`

  const apiKey = getApiKey?.(c)
  if (apiKey) return `apikey:${hash(apiKey).toString(16)}`

  const ip = clientIp(c)
  if (ip) return `ip:${ip}`
}

interface RateLimiterConfig {
  limit?: number
  windowMs?: number
  getUserId?: (c: Context) => string | undefined
  getApiKey?: (c: Context) => string | undefined
}

export function createRateLimiter(config: RateLimiterConfig = {}) {
  const { limit = 60, windowMs = 60000, getUserId, getApiKey } = config
  const keys = new WeakMap<Context, string | undefined>()
  const keyOf = (c: Context) => {
    if (!keys.has(c)) keys.set(c, generateRateLimitKey(c, getUserId, getApiKey))
    return keys.get(c)
  }

  return rateLimiter({
    limit,
    windowMs,
    skip: (c) => keyOf(c) === undefined,
    keyGenerator: (c) => keyOf(c) ?? "",
    handler: (c) => jsonError(c, 429, "TOO_MANY_REQUESTS", "Too Many Requests"),
  })
}

export const rateLimiterMiddleware = createRateLimiter({
  limit: env.HONO_RATE_LIMIT,
  windowMs: env.HONO_RATE_LIMIT_WINDOW_MS,
})

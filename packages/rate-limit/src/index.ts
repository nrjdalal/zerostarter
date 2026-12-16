import { getConnInfo } from "@hono/bun"
import { env } from "@packages/env/rate-limit"
import { getIP } from "better-auth/api"
import type { Context, MiddlewareHandler } from "hono"
import { rateLimiter } from "hono-rate-limiter"
import { createMiddleware } from "hono/factory"
import { HTTPException } from "hono/http-exception"

const CLIENT_IP_HEADER = "x-client-ip"

export const ipAddress = { ipAddressHeaders: [CLIENT_IP_HEADER] }

const peerAddress = (c: Context) => {
  try {
    return getConnInfo(c).remote.address
  } catch {
    return undefined
  }
}

// WHY: on Vercel the platform's x-real-ip names the client; elsewhere the socket peer does, and x-forwarded-for counts only past peers TRUSTED_PROXIES lists.
const resolve = (c: Context) => {
  const headers = c.req.raw.headers
  const peer = peerAddress(c)
  const chain =
    process.env.VERCEL === "1"
      ? headers.get("x-real-ip")
      : env.TRUSTED_PROXIES.length && peer
        ? [headers.get("x-forwarded-for"), peer].filter(Boolean).join(", ")
        : peer
  return getIP(new Headers({ "x-forwarded-for": chain ?? "" }), {
    advanced: { ipAddress: { trustedProxies: env.TRUSTED_PROXIES } },
  })
}

export const clientIp = createMiddleware(async (c, next) => {
  const ip = resolve(c)
  c.req.raw.headers.delete(CLIENT_IP_HEADER)
  if (ip) c.req.raw.headers.set(CLIENT_IP_HEADER, ip)
  await next()
})

export const rateLimit = (
  options: { by?: (c: Context) => string | undefined; factor?: number } = {},
): MiddlewareHandler =>
  rateLimiter({
    handler: () => {
      throw new HTTPException(429, { message: "Too Many Requests" })
    },
    keyGenerator: (c) => {
      const id = options.by?.(c)
      return id ? `id:${id}` : `ip:${c.req.header(CLIENT_IP_HEADER) ?? ""}`
    },
    limit: env.HONO_RATE_LIMIT * (options.factor ?? 1),
    windowMs: env.HONO_RATE_LIMIT_WINDOW_MS,
  })

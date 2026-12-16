import { createHash } from "node:crypto"

import { withDb } from "@packages/db/worker"
import type { Context, ExecutionContext, Hono, MiddlewareHandler } from "hono"
import { defineWebSocketHelper, WSContext } from "hono/ws"

// The Cloudflare Worker's side of @/lib/server, @arcjet/ip, bun and hono-rate-limiter: wrangler.jsonc aliases all four here, so the Bun, Docker and Vercel builds never load this file.

declare const WebSocketPair: new () => [WebSocket, WebSocket & { accept: () => void }]

type Env = {
  HYPERDRIVE: { connectionString: string }
  RATE_LIMITER: { limit: (options: { key: string }) => Promise<{ success: boolean }> }
}

// WHY: @hono/cloudflare-workers' helper never calls onOpen, where /api/health/ws sends its first snapshot and starts its heartbeat, so this one calls it once the socket is accepted.
export const upgradeWebSocket = defineWebSocketHelper(async (c, events) => {
  if (c.req.header("Upgrade") !== "websocket") return
  const [client, server] = new WebSocketPair()
  const ws = new WSContext({
    close: (code, reason) => server.close(code, reason),
    raw: server,
    get readyState() {
      return server.readyState as 0 | 1 | 2 | 3
    },
    send: (data) => server.send(data),
    url: null,
  })
  server.addEventListener("close", (event) => events.onClose?.(event, ws))
  server.addEventListener("error", (event) => events.onError?.(event, ws))
  server.addEventListener("message", (event) => events.onMessage?.(event, ws))
  server.accept()
  events.onOpen?.(new Event("open"), ws)
  return new Response(null, { status: 101, webSocket: client } as ResponseInit)
})

export const createServer = (app: Hono) => ({
  fetch: (request: Request, env: Env, ctx: ExecutionContext) =>
    withDb(env.HYPERDRIVE.connectionString, ctx, async () => app.fetch(request, env, ctx)),
})

// The rate limiter's imports. Cloudflare sets CF-Connecting-IP on every request to a Worker, and a client cannot set it.
export const findIp = (request: Request) => request.headers.get("cf-connecting-ip") ?? ""
export const hash = (input: string) =>
  BigInt(`0x${createHash("sha256").update(input).digest("hex").slice(0, 16)}`)
export const randomUUIDv7 = () => crypto.randomUUID()

// WHY: hono-rate-limiter's memory store starts a timer as its module loads, which a Worker refuses, so the Worker counts through the rate limiting binding wrangler.jsonc sets.
export const rateLimiter =
  (config: {
    handler: (c: Context) => Response
    keyGenerator: (c: Context) => string | Promise<string>
  }): MiddlewareHandler =>
  async (c, next) => {
    const { success } = await (c.env as Env).RATE_LIMITER.limit({
      key: await config.keyGenerator(c),
    })
    if (!success) return config.handler(c)
    await next()
  }

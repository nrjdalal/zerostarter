import { upgradeWebSocket as bunUpgradeWebSocket, websocket } from "@hono/bun"
import { createAdaptorServer, upgradeWebSocket as nodeUpgradeWebSocket } from "@hono/node-server"
import { env } from "@packages/env/api-hono"
import type { Hono } from "hono"
import { WebSocketServer } from "ws"

// On Vercel we serve WebSockets through the Node adapter (@hono/node-server + ws), the setup Vercel documents for Hono; everywhere else (local, Docker/self-host) Bun.serve() owns the socket via @hono/bun.
const onVercel = process.env.VERCEL === "1"

// Both adapters accept the same handler factory; the cast collapses their otherwise non-unionable signatures to one callable type. Registered on a route in index.ts.
export const upgradeWebSocket = onVercel
  ? (nodeUpgradeWebSocket as typeof bunUpgradeWebSocket)
  : bunUpgradeWebSocket

// WHY: Vercel runs vercel.json's schedules itself, so elsewhere each one runs in this process through the same route and secret, in UTC as on Vercel; `bun --hot` stops every Bun.cron job before a reload, so a save never doubles one.
export const scheduleJobs = (
  app: Hono,
  schedules: Record<string, { path: string; requestMethod: string; schedule: string }>,
) => {
  if (onVercel || !env.CRON_SECRET) return
  const headers = { authorization: `Bearer ${env.CRON_SECRET}` }
  for (const { path, requestMethod: method, schedule } of Object.values(schedules)) {
    Bun.cron(schedule, () => app.request(path, { headers, method }), { tz: "UTC" })
  }
}

// On Vercel, return the Node http.Server, never listened (Vercel hangs a function whose server already listens), so the platform drives all traffic including the WebSocket upgrade; elsewhere return the Bun.serve() shape so Bun owns fetch + the socket. Off Vercel it honors process.env.PORT when set (portless assigning a dev port), else HONO_PORT.
// `routes` are GET handlers Bun.serve() runs before Hono, so no middleware sees them; on Vercel, Hono answers those paths itself.
export const createServer = (
  app: Hono,
  routes: Record<string, { GET: (req: Request) => Response }> = {},
) => {
  const port = process.env.PORT ? Number(process.env.PORT) : env.HONO_PORT
  return onVercel
    ? createAdaptorServer({
        fetch: app.fetch,
        websocket: { server: new WebSocketServer({ noServer: true }) },
      })
    : {
        fetch: app.fetch,
        hostname: env.HOST,
        port,
        routes,
        websocket,
      }
}

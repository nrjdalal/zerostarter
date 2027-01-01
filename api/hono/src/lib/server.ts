import { upgradeWebSocket as bunUpgradeWebSocket, websocket } from "@hono/bun"
import { createAdaptorServer, upgradeWebSocket as nodeUpgradeWebSocket } from "@hono/node-server"
import { env } from "@packages/env/api-hono"
import type { Server } from "bun"
import type { Hono } from "hono"
import { WebSocketServer } from "ws"

// On Vercel we serve WebSockets through the Node adapter (@hono/node-server + ws), the setup Vercel documents for Hono; everywhere else (local, Docker/self-host) Bun.serve() owns the socket via @hono/bun.
export const onVercel = process.env.VERCEL === "1"

// WHY: Bun is process 1 in the image, where a SIGTERM with no handler is ignored, so each stop took Docker's whole 10 s. Requests under way get their answer first; waiting for stop() itself would also wait for every open WebSocket.
let server: Server<unknown> | undefined
if (!onVercel)
  process.once("SIGTERM", async () => {
    server?.stop()
    while (server?.pendingRequests) await Bun.sleep(50)
    process.exit()
  })

// Both adapters accept the same handler factory; the cast collapses their otherwise non-unionable signatures to one callable type. Registered on a route in index.ts.
export const upgradeWebSocket = onVercel
  ? (nodeUpgradeWebSocket as typeof bunUpgradeWebSocket)
  : bunUpgradeWebSocket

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
        fetch: (req: Request, self: Server<unknown>) => {
          server = self
          return app.fetch(req, self)
        },
        hostname: env.HOST,
        port,
        routes,
        websocket,
      }
}

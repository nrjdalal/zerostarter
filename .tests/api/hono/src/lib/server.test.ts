import { expect, test } from "bun:test"

import { probe } from "../../../../probe"
import { fromRoot } from "../../../../root"

const API = fromRoot("api/hono")

// server.ts reads VERCEL once, when it loads, so the Vercel branch runs in a child process of its own.
const PROBE = `
import { Hono } from "hono"
import { createServer, upgradeWebSocket } from "./src/lib/server"

const app = new Hono().get("/ws", upgradeWebSocket(() => ({ onOpen: (_event, ws) => ws.send("hello") })))
const server = createServer(app) as import("node:http").Server
await Bun.sleep(200)
const listening = server.listening
if (!listening) await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
const { port } = server.address() as { port: number }
const ws = new WebSocket("ws://127.0.0.1:" + port + "/ws")
const message = await new Promise<string>((resolve, reject) => {
  ws.onmessage = (event) => resolve(String(event.data))
  ws.onerror = () => reject(new Error("the upgrade failed"))
  setTimeout(() => reject(new Error("no message in 3s")), 3000).unref()
})
ws.close()
server.close()
console.log(JSON.stringify({ listening, message, stops: process.listenerCount("SIGTERM") }))
`

test("on Vercel, createServer returns a server that has not listened, whose WebSocket route still upgrades", async () => {
  const { answer, err } = await probe(PROBE, { PORT: "0", VERCEL: "1" })
  expect(err).toBe("")
  // Vercel hangs a function whose default export already listens, so the platform must be the one to listen
  expect(answer).toEqual({ listening: false, message: "hello", stops: 0 })
})

const HOSTNAME_PROBE = `
import { Hono } from "hono"
import { createServer } from "./src/lib/server"

console.log(JSON.stringify({ hostname: (createServer(new Hono()) as { hostname?: string }).hostname ?? null }))
`

const hostnameFor = async (env: Record<string, string>) => {
  const { HOST: _, ...rest } = process.env
  const proc = Bun.spawn([process.execPath, "-e", HOSTNAME_PROBE], {
    cwd: API,
    env: { ...rest, SKIP_ENV_VALIDATION: "true", ...env },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited])
  expect(code).toBe(0)
  return JSON.parse(out).hostname
}

test("off Vercel, the server binds the host HOST names, so the dev wrapper's 127.0.0.1 keeps it on loopback", async () => {
  expect(await hostnameFor({ HOST: "127.0.0.1" })).toBe("127.0.0.1")
  expect(await hostnameFor({ HOST: "0.0.0.0" })).toBe("0.0.0.0")
})

test("off Vercel with no HOST, the server keeps Bun's default binding, as production and Docker do", async () => {
  expect(await hostnameFor({})).toBe(null)
})

const STOP_PROBE = `
import { Hono } from "hono"
import { createServer, upgradeWebSocket } from "./src/lib/server"

const app = new Hono()
  .get("/slow", async (c) => {
    console.log("asked")
    await Bun.sleep(500)
    return c.text("done")
  })
  .get("/ws", upgradeWebSocket(() => ({})))
// WHY: the real API holds a database pool, so its process does not end by itself.
setInterval(() => {}, 1000)
console.log(Bun.serve(createServer(app) as Parameters<typeof Bun.serve>[0]).url.href)
`

// WHY: Windows has no SIGTERM to catch, so there the process ends at once.
test.skipIf(process.platform === "win32")(
  "off Vercel, a stop refuses a new request, answers the one under way, then ends the server",
  async () => {
    const { VERCEL: _, ...rest } = process.env
    const proc = Bun.spawn([process.execPath, "-e", STOP_PROBE], {
      cwd: API,
      env: { ...rest, HOST: "127.0.0.1", PORT: "0", SKIP_ENV_VALIDATION: "true" },
      stdout: "pipe",
    })
    const out = proc.stdout.getReader()
    const line = async () => new TextDecoder().decode((await out.read()).value).trim()
    const url = await line()
    // WHY: an open WebSocket must not hold the stop.
    const socket = new WebSocket(url.replace("http", "ws") + "ws")
    await new Promise((resolve) => (socket.onopen = resolve))
    const slow = fetch(url + "slow").then((r) => r.text())
    expect(await line()).toBe("asked")
    proc.kill("SIGTERM")
    await Bun.sleep(200)
    expect(
      await fetch(url).then(
        () => "taken",
        () => "refused",
      ),
    ).toBe("refused")
    expect(await slow).toBe("done")
    expect(await proc.exited).toBe(0)
  },
)

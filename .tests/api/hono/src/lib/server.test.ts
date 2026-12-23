import { expect, test } from "bun:test"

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
  setTimeout(() => reject(new Error("no message in 3s")), 3000)
})
ws.close()
server.close()
console.log(JSON.stringify({ listening, message }))
`

test("on Vercel, createServer returns a server that has not listened, whose WebSocket route still upgrades", async () => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: API,
    env: { ...process.env, PORT: "0", SKIP_ENV_VALIDATION: "true", VERCEL: "1" },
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
  // Vercel hangs a function whose default export already listens, so the platform must be the one to listen
  expect(JSON.parse(out)).toEqual({ listening: false, message: "hello" })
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

const SCHEDULE_PROBE = `
import { Hono } from "hono"
import { scheduleJobs } from "./src/lib/server"

const app = new Hono().on(["GET", "POST"], "/api/jobs/:name", (c) =>
  c.text([c.req.method, c.req.param("name"), c.req.header("authorization")].join(" ")),
)
const { parse } = Bun.cron
const registered: { next: string; ran: string }[] = []
Bun.cron = async (schedule, handler, options) => {
  const entry = { next: parse(schedule, Date.UTC(2026, 0, 1), options).toISOString(), ran: "" }
  registered.push(entry)
  entry.ran = await (await handler()).text()
}
scheduleJobs(app, {
  a: { path: "/api/jobs/a", requestMethod: "GET", schedule: "0 3 * * *" },
  b: { path: "/api/jobs/b", requestMethod: "POST", schedule: "*/5 * * * *" },
})
await Bun.sleep(50)
console.log(JSON.stringify(registered))
`

const scheduled = async (env: Record<string, string>) => {
  const proc = Bun.spawn([process.execPath, "-e", SCHEDULE_PROBE], {
    cwd: API,
    env: {
      ...process.env,
      CRON_SECRET: "",
      SKIP_ENV_VALIDATION: "true",
      TZ: "Asia/Kolkata",
      VERCEL: "",
      ...env,
    },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited])
  expect(code).toBe(0)
  return JSON.parse(out)
}

test("off Vercel with CRON_SECRET set, each schedule calls its path by its method with the secret, in UTC on a machine in another zone", async () => {
  expect(await scheduled({ CRON_SECRET: "test-only-cron-secret-0123456789" })).toEqual([
    {
      next: "2026-01-01T03:00:00.000Z",
      ran: "GET a Bearer test-only-cron-secret-0123456789",
    },
    {
      next: "2026-01-01T00:05:00.000Z",
      ran: "POST b Bearer test-only-cron-secret-0123456789",
    },
  ])
})

test("with CRON_SECRET unset, or on Vercel, where Vercel runs the schedules, nothing is scheduled", async () => {
  expect(await scheduled({})).toEqual([])
  expect(await scheduled({ CRON_SECRET: "test-only-cron-secret-0123456789", VERCEL: "1" })).toEqual(
    [],
  )
})

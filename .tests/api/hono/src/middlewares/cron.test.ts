import { expect, test } from "bun:test"

import { join } from "pathe"

const API = join(import.meta.dir, "../../../../../api/hono")

const SECRET = "test-only-cron-secret-0123456789"

// WHY: env reads CRON_SECRET once, when it loads, so each setting runs in a child process of its own.
const PROBE = `
import { Hono } from "hono"
import { errorHandler } from "./src/lib/error"
import { requireCronSecret } from "./src/middlewares/cron"

const app = new Hono().use("*", requireCronSecret).get("/job", (c) => c.text("ran"))
app.onError(errorHandler)
const headers = {
  missing: undefined,
  right: "Bearer ${SECRET}",
  shorter: "Bearer ${SECRET.slice(1)}",
  wrong: "Bearer ${SECRET.replace("t", "T")}",
}
const out: Record<string, number> = {}
for (const [name, authorization] of Object.entries(headers)) {
  out[name] = (await app.request("/job", { headers: authorization ? { authorization } : {} })).status
}
console.log(JSON.stringify(out))
`

const statuses = async (secret: string) => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: API,
    env: { ...process.env, CRON_SECRET: secret, SKIP_ENV_VALIDATION: "true" },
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
  return JSON.parse(out)
}

test("with CRON_SECRET unset, every job answers 404, so the jobs are off and unseen", async () => {
  expect(await statuses("")).toEqual({
    missing: 404,
    right: 404,
    shorter: 404,
    wrong: 404,
  })
})

test("with CRON_SECRET set, a job runs only for the exact bearer token", async () => {
  expect(await statuses(SECRET)).toEqual({
    missing: 401,
    right: 200,
    shorter: 401,
    wrong: 401,
  })
})

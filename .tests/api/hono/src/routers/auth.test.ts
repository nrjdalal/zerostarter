import { expect, test } from "bun:test"

import { join } from "pathe"

const API = join(import.meta.dir, "../../../../../api/hono")

const PROBE = `
import { features } from "@packages/config/site"

import { routes } from "./src/index"

const out: Record<string, number> = {}
for (const on of [false, true]) {
  features.organizations = on
  const res = await routes.request("/api/auth/organization/list")
  out[on ? "on" : "off"] = res.status
}
console.log(JSON.stringify(out))
`

test("the organization routes 404 while features.organizations is off, and reach Better Auth while it is on", async () => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: API,
    env: {
      ...process.env,
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      NODE_ENV: "test",
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
    },
    stderr: "pipe",
    stdout: "pipe",
  })
  const [out, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited])
  expect(code).toBe(0)
  const status = JSON.parse(out.trim().split("\n").at(-1)!)
  expect(status.off).toBe(404)
  expect(status.on).not.toBe(404)
})

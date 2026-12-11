import { expect, test } from "bun:test"

import { join } from "pathe"

const API = join(import.meta.dir, "../../../../../api/hono")

const PROBE = `
import { routes } from "./src/index"

const out: Record<string, unknown> = {}
for (const [name, headers] of [
  ["missing", {}],
  ["untrusted", { origin: "https://elsewhere.example" }],
] as const) {
  const res = await routes.request("/api/agents/sign-in-as", { headers, method: "POST" })
  out[name] = { body: await res.json(), status: res.status }
}
console.log(JSON.stringify(out))
`

test("the agent sign-in refuses a missing or untrusted Origin with 403 FORBIDDEN", async () => {
  const proc = Bun.spawn([process.execPath, "-e", PROBE], {
    cwd: API,
    env: {
      ...process.env,
      AGENT_SIGNIN_ENABLED: "true",
      BETTER_AUTH_SECRET: "test-only-made-up-secret-0123456789abcdef",
      HONO_TRUSTED_ORIGINS: "https://app.example",
      NODE_ENV: "local",
      SKIP_ENV_VALIDATION: "true",
      VERCEL: "",
    },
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
  const refused = (message: string) => ({
    body: { error: { code: "FORBIDDEN", message } },
    status: 403,
  })
  expect(JSON.parse(out.trim().split("\n").at(-1)!)).toEqual({
    missing: refused("missing Origin header"),
    untrusted: refused("untrusted Origin"),
  })
})

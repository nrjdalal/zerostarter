import { expect, test } from "bun:test"

import { probe } from "../../../../probe"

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
  const { answer, err } = await probe(PROBE, {
    AGENT_SIGNIN_ENABLED: "true",
    HONO_TRUSTED_ORIGINS: "https://app.example",
    NODE_ENV: "local",
  })
  expect(err).toBe("")
  const refused = (message: string) => ({
    body: { error: { code: "FORBIDDEN", message } },
    status: 403,
  })
  expect(answer).toEqual({
    missing: refused("missing Origin header"),
    untrusted: refused("untrusted Origin"),
  })
})

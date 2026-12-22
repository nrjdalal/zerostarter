import { describe, expect, test } from "bun:test"

import {
  API,
  Client,
  enabled,
  POSTGRES_URL,
  signOut,
  WEB,
  withBannedAgent,
} from "../../../../stack"

// The local-only agent sign-in in api/hono/src/routers/agents.ts on a running stack: it refuses an untrusted Origin and, from a trusted one, mints a session and sends the agent to the dashboard, unless the agent is banned.

describe.skipIf(!enabled)("api/hono/src/routers/agents.ts", () => {
  test("an untrusted origin is refused", async () => {
    const response = await new Client(API).fetch("/api/agents/sign-in-as", {
      headers: { origin: "https://evil.example.com" },
      method: "POST",
    })
    expect(response.status).toBe(403)
    expect(await response.json()).toMatchSnapshot()
  })

  test("a trusted origin gets a session and the dashboard", async () => {
    const client = new Client(API)
    const response = await client.fetch("/api/agents/sign-in-as", {
      headers: { origin: WEB },
      method: "POST",
    })
    try {
      expect(response.status).toBe(302)
      expect(response.headers.get("location")).toBe(`${WEB}/dashboard`)
      expect(client.cookies.size).toBeGreaterThan(0)
    } finally {
      await signOut(client)
    }
  })

  test.skipIf(!POSTGRES_URL)("a banned agent is refused with no session", async () => {
    await withBannedAgent(async () => {
      const client = new Client(API)
      const response = await client.fetch("/api/agents/sign-in-as", {
        headers: { origin: WEB },
        method: "POST",
      })
      expect(response.status).toBe(403)
      expect(await response.json()).toMatchSnapshot()
      expect(client.cookies.size).toBe(0)
    })
  })
})

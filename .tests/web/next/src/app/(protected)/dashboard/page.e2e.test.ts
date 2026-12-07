import { describe, expect, test } from "bun:test"

import { Client, enabled, signInAsAgent, signOut, WEB, withAgent } from "../../../../../../stack"

const TEXT = "Intentionally empty"

describe.skipIf(!enabled)("web/next/src/app/(protected)/dashboard/page.tsx", () => {
  test("an anonymous visitor's response holds none of the dashboard", async () => {
    expect(await (await new Client(WEB).fetch("/dashboard")).text()).not.toContain(TEXT)
  })

  test("a session ended elsewhere gets none of the dashboard", async () => {
    const agent = await signInAsAgent()
    await agent.fetch("/api/auth/get-session")
    const kept = new Map(agent.cookies)
    await signOut(agent)
    for (const [name, value] of kept) agent.cookies.set(name, value)
    expect(await (await agent.fetch(`${WEB}/dashboard`)).text()).not.toContain(TEXT)
  })

  test("the signed-in agent gets the dashboard", async () => {
    await withAgent(async (agent) => {
      const response = await agent.fetch(`${WEB}/dashboard`)
      expect(response.status).toBe(200)
      const html = await response.text()
      expect(html).toContain("Dashboard")
      expect(html).toContain("agent@local.host")
      expect(html).toContain(TEXT)
    })
  })

  test("a made-up session cookie, under any prefix, passes the routing table and gets none of the page", async () => {
    for (const name of [
      "__Secure-better-auth.session_token",
      "better-auth.session_token",
      "canary.session_token",
    ]) {
      const visitor = new Client(WEB)
      visitor.cookies.set(name, "made-up")
      const response = await visitor.fetch("/dashboard")
      expect(response.status).toBe(200)
      const html = await response.text()
      expect(html).toContain("NEXT_REDIRECT;replace;/;307;")
      expect(html).not.toContain(TEXT)
    }
  })
})

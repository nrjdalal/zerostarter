import { describe, expect, test } from "bun:test"

import { Client, enabled, WEB, withAgent } from "../../../../../../stack"

describe.skipIf(!enabled)("web/next/src/app/(protected)/dashboard/page.tsx", () => {
  test("the signed-in agent gets the dashboard", async () => {
    await withAgent(async (agent) => {
      const response = await agent.fetch(`${WEB}/dashboard`)
      expect(response.status).toBe(200)
      const html = await response.text()
      expect(html).toContain("Dashboard")
      expect(html).toContain("agent@local.host")
    })
  })

  test("a visitor with a made-up session cookie gets none of the page", async () => {
    const visitor = new Client(WEB)
    visitor.cookies.set("better-auth.session_token", "made-up")
    const html = await (await visitor.fetch("/dashboard")).text()
    expect(html).toContain("NEXT_REDIRECT;replace;/;307;")
    expect(html).not.toContain("Intentionally empty")
  })
})

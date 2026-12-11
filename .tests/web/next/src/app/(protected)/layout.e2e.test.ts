import { describe, expect, test } from "bun:test"

import { Client, enabled, WEB, withAgent } from "../../../../../stack"

// The protected layout in web/next/src/app/(protected)/layout.tsx on a running stack: an anonymous visitor is sent home (by the redirects() rule in web/next/next.config.ts, before the layout renders), and the signed-in agent, carrying the API's session cookie, gets the dashboard.

describe.skipIf(!enabled)("web/next/src/app/(protected)/layout.tsx", () => {
  test("an anonymous visitor is sent home", async () => {
    const response = await new Client(WEB).fetch("/dashboard")
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("/")
  })

  test("an anonymous visitor's client navigation is sent home", async () => {
    const response = await new Client(WEB).fetch("/dashboard", { headers: { rsc: "1" } })
    expect(response.status).toBe(307)
    expect(response.headers.get("location")).toBe("/")
  })

  test("the signed-in agent gets the dashboard", async () => {
    await withAgent(async (agent) => {
      const response = await agent.fetch(`${WEB}/dashboard`)
      expect(response.status).toBe(200)
      // A production build sends `private, no-cache, no-store, max-age=0, must-revalidate` and next dev its own `no-store`: no-store is the directive both send, and the one that keeps a signed-in page out of every cache.
      const directives = (response.headers.get("cache-control") ?? "").split(",")
      expect(directives.map((directive) => directive.trim())).toContain("no-store")
    })
  })

  test("the sidebar opens from its cookie", async () => {
    await withAgent(async (agent) => {
      for (const [cookie, state] of [
        ["true", "expanded"],
        ["false", "collapsed"],
      ]) {
        agent.cookies.set("sidebar_state", cookie)
        const response = await agent.fetch(`${WEB}/dashboard`)
        expect(await response.text()).toContain(`data-state="${state}"`)
      }
    })
  })
})

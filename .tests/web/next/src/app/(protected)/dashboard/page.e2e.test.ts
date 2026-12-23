import { describe, expect, test } from "bun:test"

import { features } from "../../../../../../../packages/config/src/site"
import {
  Client,
  enabled,
  POSTGRES_URL,
  signInAsAgent,
  signOut,
  WEB,
  withAgent,
  withBannedAgent,
} from "../../../../../../stack"

const ORG_SLUG = "restore-org"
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

  test.skipIf(!POSTGRES_URL)("a banned user's session gets none of the dashboard", async () => {
    await withBannedAgent(async (agent) => {
      expect(await (await agent.fetch(`${WEB}/dashboard`)).text()).not.toContain(TEXT)
    })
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

  test("a made-up session cookie of this site's own name gets none of the page and no shell", async () => {
    for (const name of ["__Secure-better-auth.session_token", "better-auth.session_token"]) {
      const visitor = new Client(WEB)
      visitor.cookies.set(name, "made-up")
      const response = await visitor.fetch("/dashboard")
      expect(response.status).toBe(200)
      const html = await response.text()
      expect(html).toContain("NEXT_REDIRECT;replace;/;307;")
      expect(html).not.toContain(TEXT)
      expect(html).not.toContain('data-slot="sidebar')
    }
  })

  test("another site's session cookie is sent home by the routing table", async () => {
    for (const name of ["__Secure-canary.session_token", "canary.session_token"]) {
      const visitor = new Client(WEB)
      visitor.cookies.set(name, "made-up")
      const response = await visitor.fetch("/dashboard")
      expect(response.status).toBe(307)
      expect(response.headers.get("location")).toBe("/")
    }
  })

  if (features.organizations) {
    test("a typed-URL load restores the saved organization", async () => {
      await withAgent(async (agent) => {
        const { body: organizations } = await agent.json<{ id: string; slug: string }[]>(
          "/api/auth/organization/list",
        )
        for (const org of organizations) {
          if (org.slug === ORG_SLUG) {
            await agent.send("POST", "/api/auth/organization/delete", { organizationId: org.id })
          }
        }
        const created = await agent.send<{ id: string }>("POST", "/api/auth/organization/create", {
          name: "Restore Org",
          keepCurrentActiveOrganization: true,
          slug: ORG_SLUG,
        })
        expect(created.status).toBe(200)
        const organizationId = created.body.id
        try {
          const user = await agent.json<{ data: { id: string } }>("/api/v1/user")
          agent.cookies.set(`last-active-org_${user.body.data.id}`, organizationId)

          const response = await agent.fetch(`${WEB}/dashboard`)
          expect(response.status).toBe(200)
          await response.text()

          const session = await agent.json<{ session: { activeOrganizationId: string | null } }>(
            "/api/auth/get-session?disableCookieCache=true",
          )
          expect(session.body.session.activeOrganizationId).toBe(organizationId)
        } finally {
          await agent.send("POST", "/api/auth/organization/delete", { organizationId })
        }
      })
    })
  }
})
